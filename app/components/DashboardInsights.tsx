"use client";

import { useState, useEffect, useRef, KeyboardEvent } from "react";

interface Props {
  currentUser: any;
}

export default function DashboardInsights({ currentUser }: Props) {
  const [insights, setInsights] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [chatMessages, setChatMessages] = useState<{ role: "assistant" | "user"; content: string }[]>([
    { role: "assistant", content: "Hi! Ask about blockers, owners, timelines, or priorities." },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState("");
  const chatRef = useRef<HTMLDivElement | null>(null);
  const quickPrompts = [
    "What’s blocking us?",
    "Who owns critical tasks?",
    "Are we on track?",
    "What to do this week?",
  ];

  async function fetchInsights() {
    if (!currentUser) return;
    
    setLoading(true);
    setError("");
    
    try {
      const token = localStorage.getItem("token");
      const res = await fetch("/api/dashboard-insights", {
        headers: { Authorization: `Bearer ${token}` },
      });
      
      const data = await res.json();
      
      if (!res.ok) {
        setError(data.error || "Failed to generate insights");
        return;
      }
      
      setInsights(data.insights);
    } catch (err: any) {
      console.error("Error fetching insights:", err);
      setError("Failed to load insights");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (currentUser) {
      fetchInsights();
    }
  }, [currentUser]);

  useEffect(() => {
    if (chatRef.current) {
      chatRef.current.scrollTop = chatRef.current.scrollHeight;
    }
  }, [chatMessages]);

  async function sendChatQuestion() {
    const question = chatInput.trim();
    if (!question) return;

    setChatMessages((prev) => [...prev, { role: "user", content: question }]);
    setChatInput("");
    setChatError("");
    setChatLoading(true);

    try {
      const token = localStorage.getItem("token");
      if (!token) throw new Error("You need to be signed in to chat.");

      const res = await fetch("/api/dashboard-insights/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ question }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Chatbot is unavailable right now.");

      setChatMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.answer || "No answer available." },
      ]);
    } catch (err: any) {
      setChatError(err.message || "Failed to get an answer.");
      setChatMessages((prev) => [
        ...prev,
        { role: "assistant", content: "I couldn’t fetch an answer. Please try again soon." },
      ]);
    } finally {
      setChatLoading(false);
    }
  }

  const handleChatKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !chatLoading) {
      e.preventDefault();
      sendChatQuestion();
    }
  };

  const formatInsights = (text: string) => {
    // Split by lines and format
    return text.split('\n').map((line, index) => {
      line = line.trim();
      if (!line) return null;
      
      // Check if line is a header (contains **)
      if (line.includes('**')) {
        const headerText = line.replace(/\*\*/g, '');
        return (
          <h3 key={index} className="text-lg font-semibold mt-4 mb-2 text-gray-800">
            {headerText}
          </h3>
        );
      }
      
      // Check if line is a bullet point
      if (line.startsWith('•')) {
        return (
          <li key={index} className="text-gray-600 mb-1 ml-4">
            {line.substring(1).trim()}
          </li>
        );
      }
      
      return (
        <p key={index} className="text-gray-600 mb-2">
          {line}
        </p>
      );
    });
  };

  return (
    <div className="bg-linear-to-br from-gray-100 to-blue-100 border border-gray-200 rounded-xl p-6 shadow-md">
      <div className="lg:grid lg:grid-cols-12 lg:gap-6">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold text-gray-800 flex items-center gap-2">
              AI Insights
            </h2>
            <button
              onClick={fetchInsights}
              disabled={loading}
              className="text-sm px-3 py-1 bg-blue-600 text-white hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed rounded-lg transition"
            >
              {loading ? "Generating..." : "Refresh"}
            </button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-8">
              <div className="animate-pulse text-blue-500">
                <p className="text-center">Analyzing your dashboard...</p>
                <p className="text-sm text-gray-400 text-center mt-2">This may take a few seconds</p>
              </div>
            </div>
          ) : error ? (
            <div className="bg-red-100 border border-red-400 rounded-lg p-4 text-red-800">
              <p className="font-semibold">Error</p>
              <p className="text-sm mt-1">{error}</p>
              <button
                onClick={fetchInsights}
                className="mt-3 text-sm px-3 py-1 bg-red-500 text-white hover:bg-red-600 rounded transition"
              >
                Try Again
              </button>
            </div>
          ) : insights ? (
            <div className="space-y-1">
              {formatInsights(insights)}
            </div>
          ) : (
            <p className="text-gray-400 text-center py-8">
              No insights available. Click refresh to generate.
            </p>
          )}

          <div className="mt-4 pt-4 border-t border-gray-200 text-xs text-gray-500">
            <p>Note: AI insights are generated based on your current dashboard data and role-specific responsibilities.</p>
          </div>
        </div>

        <div className="lg:col-span-5 mt-6 lg:mt-0">
          <div className="h-full bg-white border border-indigo-100 rounded-xl p-4 shadow-sm flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-lg font-semibold text-gray-800">Insights Chatbot</h3>
                <p className="text-xs text-gray-500">Grounded in your dashboard data</p>
              </div>
              {chatLoading && <span className="text-xs text-indigo-500">Thinking...</span>}
            </div>

            <div
              ref={chatRef}
              className="flex-1 overflow-y-auto space-y-3 rounded-lg bg-indigo-50/60 border border-indigo-100 p-3"
            >
              {chatMessages.map((m, i) => (
                <div key={`${m.role}-${i}`} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${
                      m.role === "user"
                        ? "bg-indigo-600 text-white"
                        : "bg-white text-gray-800 border border-indigo-100"
                    }`}
                  >
                    {m.content}
                  </div>
                </div>
              ))}
              {chatError && <p className="text-xs text-red-500">{chatError}</p>}
            </div>

            <div className="mt-3 flex gap-2">
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={handleChatKeyDown}
                placeholder="Ask about blockers, owners, timelines..."
                className="flex-1 rounded-lg border border-indigo-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                onClick={sendChatQuestion}
                disabled={chatLoading || !chatInput.trim()}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                Send
              </button>
            </div>

            <div className="mt-2 flex flex-wrap gap-2">
              {quickPrompts.map((p) => (
                <button
                  key={p}
                  onClick={() => setChatInput(p)}
                  className="text-xs px-3 py-1 rounded-full border border-indigo-200 text-indigo-700 hover:bg-indigo-50 transition"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
