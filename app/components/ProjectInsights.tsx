"use client";

import { KeyboardEvent, useEffect, useRef, useState } from "react";

interface Props {
  projectId: string;
  projectTitle: string;
  onClose: () => void;
}

export default function ProjectInsights({ projectId, projectTitle, onClose }: Props) {
  const [insights, setInsights] = useState("");
  const [stats, setStats] = useState<any>(null);
  const [projectInfo, setProjectInfo] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasLoaded, setHasLoaded] = useState(false);
  const [chatMessages, setChatMessages] = useState<{ role: "assistant" | "user"; content: string }[]>([
    {
      role: "assistant",
      content:
        "Hi! I can answer project-specific questions. Ask about blockers, deadlines, owners, or what to do next.",
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState("");

  const chatContainerRef = useRef<HTMLDivElement | null>(null);
  const quickPrompts = [
    "What are the top blockers right now?",
    "Who owns the critical tasks?",
    "Are we on track for delivery?",
    "What should I prioritize this week?",
  ];

  async function fetchProjectInsights() {
    if (!projectId) return;

    setLoading(true);
    setError("");

    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`/api/project-insights?projectId=${projectId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to generate insights");
        return;
      }

      setInsights(data.insights);
      setStats(data.stats);
      setProjectInfo(data.project);
      setHasLoaded(true);
    } catch (err: any) {
      console.error("Error fetching project insights:", err);
      setError("Failed to load project insights");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [chatMessages]);

  async function sendChatQuestion() {
    const question = chatInput.trim();
    if (!question) return;

    const userMessage = { role: "user" as const, content: question };
    setChatMessages((prev) => [...prev, userMessage]);
    setChatInput("");
    setChatError("");
    setChatLoading(true);

    try {
      const token = localStorage.getItem("token");
      if (!token) throw new Error("You need to be signed in to chat.");

      const res = await fetch("/api/project-insights/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ projectId, question }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Chatbot is unavailable right now.");
      }

      const botMessage = {
        role: "assistant" as const,
        content: data.answer || "I could not generate an answer right now. Please try again.",
      };

      setChatMessages((prev) => [...prev, botMessage]);
    } catch (err: any) {
      setChatError(err.message || "Failed to get an answer.");
      setChatMessages((prev) => [
        ...prev,
        { role: "assistant", content: "I could not fetch an answer. Please try again soon." },
      ]);
    } finally {
      setChatLoading(false);
    }
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendChatQuestion();
    }
  };

  const formatInsights = (text: string) => {
    const blocks = text.split('\n').map((line) => line.trim()).filter(Boolean);
    return blocks.map((line, index) => {
      if (!line) return null;

      const isHeader = line.startsWith("**") && line.endsWith("**");
      if (isHeader) {
        const headerText = line.replace(/\*\*/g, "");
        return (
          <h3 key={`header-${index}`} className="text-lg font-semibold mt-4 mb-2 text-white">
            {headerText}
          </h3>
        );
      }

      const bulletMarkers = ["•", "-", "*"];
      const marker = bulletMarkers.find((m) => line.startsWith(m));
      if (marker) {
        const content = line.substring(marker.length).trim();
        return (
          <li key={`bullet-${index}`} className="text-gray-300 mb-1 ml-4 list-none before:content-['•'] before:mr-2 before:text-purple-300">
            {content}
          </li>
        );
      }

      return (
        <p key={`text-${index}`} className="text-gray-300 mb-2">
          {line}
        </p>
      );
    });
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-linear-to-br from-gray-900 to-gray-800 border border-gray-700 rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-700 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-white">Project Analysis</h2>
            <p className="text-gray-400 text-sm mt-1">{projectTitle}</p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white transition p-2 hover:bg-gray-700 rounded-lg"
          >
            ✕
          </button>
        </div>

        {/* Stats Bar */}
        {stats && (
          <div className="px-6 py-4 bg-linear-to-r from-purple-900/30 to-indigo-900/30 border-b border-gray-700">
            <div className="grid grid-cols-5 gap-4 text-center">
              <div>
                <div className="text-2xl font-bold text-white">{stats.completionPercentage}%</div>
                <div className="text-xs text-gray-400">Complete</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-green-400">{stats.completedTasks}</div>
                <div className="text-xs text-gray-400">Done</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-blue-400">{stats.inProgressTasks}</div>
                <div className="text-xs text-gray-400">In Progress</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-red-400">{stats.blockedTasks}</div>
                <div className="text-xs text-gray-400">Blocked</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-gray-400">{stats.todoTasks}</div>
                <div className="text-xs text-gray-400">To Do</div>
              </div>
            </div>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-4">
              {!hasLoaded ? (
                <div className="flex flex-col items-center justify-center py-12">
                  <p className="text-gray-400 mb-4">Click the button below to generate AI-powered insights for this project</p>
                  <button
                    onClick={fetchProjectInsights}
                    disabled={loading}
                    className="px-6 py-3 bg-purple-600 hover:bg-purple-500 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg transition font-semibold"
                  >
                    {loading ? "Generating Insights..." : "Generate Insights"}
                  </button>
                </div>
              ) : loading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="animate-pulse text-purple-300">
                    <p className="text-center">Analyzing project data...</p>
                    <p className="text-sm text-gray-400 text-center mt-2">This may take a few seconds</p>
                  </div>
                </div>
              ) : error ? (
                <div className="bg-red-900/30 border border-red-700 rounded-lg p-4 text-red-200">
                  <p className="font-semibold">Error</p>
                  <p className="text-sm mt-1">{error}</p>
                  <button
                    onClick={fetchProjectInsights}
                    className="mt-3 text-sm px-3 py-1 bg-red-600 hover:bg-red-500 rounded transition"
                  >
                    Try Again
                  </button>
                </div>
              ) : insights ? (
                <>
                  {projectInfo && projectInfo.assignedTo && (
                    <div className="mb-4 p-3 bg-indigo-900/30 border border-indigo-700 rounded-lg">
                      <p className="text-sm text-gray-300">
                        Assigned to: <span className="font-semibold text-white">{projectInfo.assignedTo}</span>
                      </p>
                    </div>
                  )}
                  <div className="space-y-1">
                    {formatInsights(insights)}
                  </div>
                  <button
                    onClick={fetchProjectInsights}
                    className="mt-6 w-full py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-lg transition"
                  >
                    Refresh Insights
                  </button>
                </>
              ) : (
                <p className="text-gray-400 text-center py-8">
                  No insights available.
                </p>
              )}
            </div>

            <div className="lg:col-span-5">
              <div className="h-full bg-gray-900/40 border border-gray-700 rounded-xl p-4 flex flex-col">
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-lg font-semibold text-white">Project Chatbot</h3>
                    <p className="text-xs text-gray-400">Grounded answers using this project's data</p>
                  </div>
                  {chatLoading && <span className="text-xs text-purple-300">Thinking...</span>}
                </div>

                <div
                  ref={chatContainerRef}
                  className="flex-1 overflow-y-auto space-y-3 rounded-lg bg-gray-950/40 border border-gray-800 p-3"
                >
                  {chatMessages.map((message, idx) => (
                    <div key={`${message.role}-${idx}`} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[85%] rounded-lg px-3 py-2 text-sm shadow-sm ${
                          message.role === "user"
                            ? "bg-purple-600 text-white"
                            : "bg-gray-800 text-gray-100 border border-gray-700"
                        }`}
                      >
                        {message.content}
                      </div>
                    </div>
                  ))}
                  {chatError && <p className="text-xs text-red-300">{chatError}</p>}
                </div>

                <div className="mt-3 flex gap-2">
                  <input
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Ask about blockers, owners, timelines..."
                    className="flex-1 rounded-lg bg-gray-800 border border-gray-700 text-gray-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                  <button
                    onClick={sendChatQuestion}
                    disabled={chatLoading || !chatInput.trim()}
                    className="px-4 py-2 bg-purple-600 hover:bg-purple-500 disabled:bg-gray-700 disabled:cursor-not-allowed text-white rounded-lg text-sm transition"
                  >
                    Send
                  </button>
                </div>

                <div className="mt-2 flex flex-wrap gap-2">
                  {quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => setChatInput(prompt)}
                      className="text-xs px-3 py-1 rounded-full border border-gray-700 text-gray-300 hover:border-purple-400 hover:text-white transition"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-gray-700 bg-gray-900/50">
          <p className="text-xs text-gray-400 text-center">
            AI insights analyze the Team Lead's dashboard, task completion rates, and overall project progress
          </p>
        </div>
      </div>
    </div>
  );
}
