"use client";

import { useState, useCallback, useEffect } from "react";
import { motion } from "framer-motion";
import axios from "axios";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Header } from "@/components/dashboard/header";
import { InputSection } from "@/components/dashboard/input-section";
import { ConfigPanel } from "@/components/dashboard/config-panel";
import { ChatInterface } from "@/components/dashboard/chat-interface";
import { PreviewGrid } from "@/components/dashboard/preview-grid";
import { ActionBar } from "@/components/dashboard/action-bar";

interface EmailPreview {
  original: string[];
  generated: string;
}

export default function Dashboard() {
  const { data: session, status } = useSession();
  const router = useRouter();

  // 1. All Hooks Must Be At The Top
  const [csvData, setCsvData] = useState<string[][]>([]);
  const [prompt, setPrompt] = useState(
    "Write a friendly cold email about our SaaS product that helps teams collaborate better. Keep it concise, professional, and include a clear call-to-action."
  );
  const [model, setModel] = useState("gemini-1.5-pro");
  const [previews, setPreviews] = useState<EmailPreview[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [sentEmails, setSentEmails] = useState(0);

  const handleDataChange = useCallback((data: string[][]) => {
    setCsvData(data);
    setPreviews([]);
    setSentEmails(0);
  }, []);

  const handleProcess = useCallback(async () => {
    if (csvData.length === 0) return;
    setIsProcessing(true);
    setPreviews([]);

    try {
      const response = await axios.post("/api/generate", {
        prompt,
        model,
        csvData,
      });

      const processedPreviews: EmailPreview[] = response.data.results;
      for (let i = 0; i < processedPreviews.length; i++) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        setPreviews((prev) => [...prev, processedPreviews[i]]);
      }
    } catch (error) {
      console.error("Error generating emails:", error);
      alert("Failed to generate emails.");
    } finally {
      setIsProcessing(false);
    }
  }, [csvData, prompt, model]);

  const handleSendAll = useCallback(async () => {
    if (previews.length === 0) return;
    if (!session) {
      alert("Please connect your Gmail account first.");
      return;
    }

    setIsSending(true);
    setSentEmails(0);

    for (const preview of previews) {
      try {
        await axios.post("/api/send-email", {
          to: preview.original[0] || "unknown@example.com",
          subject: "Reaching out",
          text: preview.generated,
          session: session,
        });
        setSentEmails((prev) => prev + 1);
        await new Promise((resolve) => setTimeout(resolve, 500));
      } catch (error) {
        console.error("Failed to send email", error);
      }
    }
    setIsSending(false);
  }, [previews, session]);

  // 2. Redirect Logic Effect
  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/auth/signin");
    }
  }, [status, router]);

  // 3. Conditional Returns After Hooks
  if (status === "loading") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-primary/20 flex items-center justify-center animate-pulse text-primary border border-primary/20">
            AI
          </div>
          <p className="text-sm font-medium text-muted-foreground animate-pulse">Checking connection...</p>
        </div>
      </div>
    );
  }

  if (status === "unauthenticated") return null;

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="max-w-7xl mx-auto px-6 py-8 pb-36">
        <div className="mb-10 flex flex-col md:flex-row md:items-end md:justify-between gap-6">
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}>
            <h1 className="text-4xl font-extrabold text-foreground tracking-tight">
              Hello, <span className="text-primary">{session?.user?.name?.split(" ")[0]}</span>!
            </h1>
            <p className="mt-3 text-base text-muted-foreground max-w-2xl">
              Your personalized outreach dashboard is ready. Upload your CSV and let AI do the work.
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="px-6 py-4 rounded-2xl bg-accent/5 border border-accent/20 flex items-center gap-4"
          >
            <div className="flex flex-col">
              <span className="text-xs font-bold text-foreground">Sender Configured</span>
              <span className="text-[10px] text-muted-foreground">{session?.user?.email}</span>
            </div>
          </motion.div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-6">
            <InputSection onDataChange={handleDataChange} />
            <ConfigPanel
              prompt={prompt}
              onPromptChange={setPrompt}
              model={model}
              onModelChange={setModel}
              session={session}
            />
            <ChatInterface
              onApplyPrompt={setPrompt}
              csvHeaders={csvData.length > 0 ? csvData[0] : []}
              session={session}
            />
          </div>

          <div className="lg:sticky lg:top-24 lg:self-start">
            <PreviewGrid
              previews={previews}
              isProcessing={isProcessing}
              onGenerate={handleProcess}
              hasData={csvData.length > 0}
            />
          </div>
        </div>
      </main>

      <ActionBar
        totalEmails={csvData.length}
        sentEmails={sentEmails}
        isSending={isSending}
        onSendAll={handleSendAll}
        hasGeneratedPreviews={previews.length > 0}
      />
    </div>
  );
}
