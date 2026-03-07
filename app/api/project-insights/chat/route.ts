import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserFromToken } from "@/lib/auth";
import { summarizeRisks } from "@/lib/risk";

export async function POST(req: Request) {
  try {
    const token = req.headers.get("authorization")?.split(" ")[1] || "";
    const user = token ? await getUserFromToken(token) : null;

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const projectId = (body?.projectId as string) || "";
    const question = ((body?.question as string) || "").trim();

    if (!projectId || !question) {
      return NextResponse.json({ error: "Project ID and question are required" }, { status: 400 });
    }

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: {
        owner: true,
        assignedTo: true,
        tasks: {
          include: {
            assignee: true,
            subtasks: true,
          },
        },
        organization: true,
      },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    if (user.role === "MANAGER") {
      const org = await prisma.organization.findFirst({ where: { managerId: user.id } });
      if (!org || project.organizationId !== org.id) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
      }
    } else if (user.role === "TEAM_LEAD") {
      if (project.assignedToId !== user.id && project.ownerId !== user.id) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
      }
    } else if (user.role === "TEAM_MEMBER") {
      const isAssignedToProject = project.assignedToId === user.id;
      const hasAssignedTasks = project.tasks.some((t: any) => t.assigneeId === user.id);

      if (!isAssignedToProject && !hasAssignedTasks) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
      }
    } else {
      return NextResponse.json({ error: "Unauthorized - Only managers, team leads, and assigned team members can chat about project insights" }, { status: 403 });
    }

    const totalTasks = project.tasks.length;
    const completedTasks = project.tasks.filter((t: any) => t.status === "DONE").length;
    const inProgressTasks = project.tasks.filter((t: any) => t.status === "IN_PROGRESS").length;
    const blockedTasks = project.tasks.filter((t: any) => t.status === "BLOCKED").length;
    const todoTasks = project.tasks.filter((t: any) => t.status === "TODO").length;
    const completionPercentage = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
    const riskSummary = summarizeRisks(project.tasks);

    const taskLines = project.tasks.map((t: any) => {
      const assignee = t.assignee?.name || t.assignee?.email || "Unassigned";
      const subCount = t.subtasks?.length || 0;
      return `- ${t.title} | Status: ${t.status} | Assignee: ${assignee}${subCount ? ` | Subtasks: ${subCount}` : ""}`;
    });

    const context = `
Project: ${project.title}
Description: ${project.description || "No description"}
Assigned To: ${project.assignedTo?.name || project.assignedTo?.email || "Unassigned"}
Created By: ${project.owner?.name || project.owner?.email || "Unknown"}
Stats: ${completionPercentage}% complete | Done: ${completedTasks} | In Progress: ${inProgressTasks} | Blocked: ${blockedTasks} | Todo: ${todoTasks}
Risk Summary: ${riskSummary || "No risk data"}
Tasks:\n${taskLines.join("\n") || "No tasks available"}
    `;

    const prompt = `You are a focused project assistant. Answer the question using ONLY the data provided. If the data is missing, say so and suggest what is needed. Keep answers concise and actionable.

Project context:
${context}

User question: "${question}"

Guidelines:
- Cite task titles or counts when relevant.
- Mention blockers, owners, and risk signals when asked.
- Do not invent dates or details that are not present.
- If unrelated to the project, say the question is out of scope.`;

    const modelId = process.env.GROQ_MODEL?.trim() || "llama-3.1-70b-versatile";

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model: modelId,
        messages: [
          {
            role: "system",
            content:
              "You are a project management assistant. Stay grounded in provided data, avoid hallucinations, and keep answers concise.",
          },
          { role: "user", content: prompt },
        ],
        temperature: 0.4,
        max_tokens: 600,
      }),
    });

    const dataRes = await response.json();

    const aiAnswer = response.ok && dataRes?.choices?.length
      ? (dataRes.choices[0].message?.content as string)?.trim()
      : null;

    const fallback = buildFallbackAnswer({
      question,
      project,
      completionPercentage,
      completedTasks,
      inProgressTasks,
      blockedTasks,
      todoTasks,
    });

    return NextResponse.json({
      answer: aiAnswer || fallback,
      stats: { completionPercentage, completedTasks, inProgressTasks, blockedTasks, todoTasks },
      project: { title: project.title, assignedTo: project.assignedTo?.name || project.assignedTo?.email },
    });
  } catch (error: any) {
    console.error("❌ Project chatbot error:", error);
    return NextResponse.json({ error: error.message || "Server error" }, { status: 500 });
  }
}

function buildFallbackAnswer({
  question,
  project,
  completionPercentage,
  completedTasks,
  inProgressTasks,
  blockedTasks,
  todoTasks,
}: {
  question: string;
  project: any;
  completionPercentage: number;
  completedTasks: number;
  inProgressTasks: number;
  blockedTasks: number;
  todoTasks: number;
}) {
  const blockersLine = blockedTasks > 0 ? `${blockedTasks} task${blockedTasks === 1 ? " is" : "s are"} blocked` : "No blocked tasks reported";
  const owner = project.assignedTo?.name || project.assignedTo?.email || "Unassigned";

  return `I could not reach the AI service, but here is a data-based summary for your question: "${question}"\n- Project: ${project.title} (owner: ${owner})\n- Completion: ${completionPercentage}% (${completedTasks} done, ${inProgressTasks} in progress, ${todoTasks} to do)\n- Blockers: ${blockersLine}\nIf you need more detail, try asking about specific tasks or owners.`;
}
