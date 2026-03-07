import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserFromToken } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const token = req.headers.get("authorization")?.split(" ")[1] || "";
    const user = token ? await getUserFromToken(token) : null;
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => null);
    const question = (body?.question as string | undefined)?.trim();
    if (!question) return NextResponse.json({ error: "Question is required" }, { status: 400 });

    let projects: any[] = [];
    let tasks: any[] = [];

    if (user.role === "MANAGER") {
      const org = await prisma.organization.findFirst({ where: { managerId: user.id } });
      if (org) {
        projects = await prisma.project.findMany({
          where: { organizationId: org.id },
          include: { assignedTo: true, tasks: true },
        });
        tasks = await prisma.task.findMany({
          where: { parentTaskId: null, project: { organizationId: org.id } },
          include: { assignee: true, project: true, subtasks: true },
        });
      }
    } else if (user.role === "TEAM_LEAD") {
      projects = await prisma.project.findMany({
        where: { OR: [{ assignedToId: user.id }, { ownerId: user.id }] },
        include: { tasks: true, assignedTo: true },
      });
      tasks = await prisma.task.findMany({
        where: {
          parentTaskId: null,
          OR: [
            { assigneeId: user.id },
            { creatorId: user.id },
            { assignee: { teamLeadId: user.id } },
          ],
        },
        include: { assignee: true, project: true, subtasks: true },
      });
    } else if (user.role === "TEAM_MEMBER") {
      tasks = await prisma.task.findMany({
        where: { parentTaskId: null, assigneeId: user.id },
        include: { assignee: true, project: true, subtasks: true },
      });
      projects = await prisma.project.findMany({
        where: { tasks: { some: { assigneeId: user.id } } },
        include: { tasks: { where: { assigneeId: user.id } } },
      });
    } else if (user.role === "INDIVIDUAL") {
      projects = await prisma.project.findMany({
        where: { ownerId: user.id },
        include: { tasks: true },
      });
      tasks = await prisma.task.findMany({
        where: { parentTaskId: null, OR: [{ assigneeId: user.id }, { creatorId: user.id }] },
        include: { assignee: true, project: true, subtasks: true },
      });
    }

    const stats = {
      totalProjects: projects.length,
      totalTasks: tasks.length,
      completedTasks: tasks.filter((t: any) => t.status === "DONE").length,
      inProgressTasks: tasks.filter((t: any) => t.status === "IN_PROGRESS").length,
      blockedTasks: tasks.filter((t: any) => t.status === "BLOCKED").length,
      todoTasks: tasks.filter((t: any) => t.status === "TODO").length,
    };

    const context = {
      userRole: user.role,
      userName: user.name || user.email,
      stats,
      projects: projects.map((p: any) => ({
        title: p.title,
        assignedTo: p.assignedTo?.name || p.assignedTo?.email,
        tasksCount: p.tasks?.length || 0,
        deadline: p.deadline,
      })),
      tasks: tasks.map((t: any) => ({
        title: t.title,
        status: t.status,
        project: t.project?.title,
        assignee: t.assignee?.name || t.assignee?.email,
        dueDate: t.dueDate,
        subtasks: t.subtasks?.length || 0,
      })),
    };

    const prompt = `You are a dashboard assistant. Answer ONLY with the data provided.
User: ${context.userName} (${context.userRole})
Stats: ${JSON.stringify(context.stats)}
Projects: ${context.projects
      .map((p) => `${p.title} (${p.tasksCount} tasks${p.assignedTo ? `, ${p.assignedTo}` : ""})`)
      .join("; ") || "none"}
Tasks: ${context.tasks
      .map((t) => `${t.title} - ${t.status}${t.project ? ` [${t.project}]` : ""}${t.assignee ? ` (${t.assignee})` : ""}`)
      .join("; ") || "none"}
Question: "${question}"
Guidelines:
- Be concise and actionable.
- Mention blockers, owners, counts, deadlines if present.
- If data is missing, say what is missing; do not invent details.`;

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile",
        messages: [
          { role: "system", content: "Project dashboard assistant. Stay grounded; no hallucinations." },
          { role: "user", content: prompt },
        ],
        temperature: 0.4,
        max_tokens: 600,
      }),
    });

    const dataRes = await response.json();
    const aiAnswer =
      response.ok && dataRes?.choices?.length
        ? (dataRes.choices[0].message?.content as string | undefined)?.trim()
        : null;

    const fallback = `I could not reach the AI service. Data: ${context.stats.completedTasks}/${context.stats.totalTasks} done; ${context.stats.blockedTasks} blocked; ${context.projects.length} projects. Ask about specific tasks or projects.`;

    return NextResponse.json({ answer: aiAnswer || fallback });
  } catch (err: any) {
    console.error("Dashboard chatbot error:", err);
    return NextResponse.json({ error: err.message || "Server error" }, { status: 500 });
  }
}
