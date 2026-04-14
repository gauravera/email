import { NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/prisma";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

export async function POST(request: Request) {
  try {
    const session = await getServerSession();
    const { prompt, model, csvData, campaignName } = await request.json();

    if (
      !prompt ||
      !csvData ||
      !Array.isArray(csvData) ||
      csvData.length === 0
    ) {
      return NextResponse.json(
        { error: "Invalid request payload" },
        { status: 400 },
      );
    }

    // Determine headers and data rows
    let headers: string[] = [];
    let dataToProcess: string[][] = [];

    if (
      csvData.length > 1 &&
      csvData[0].some(
        (c: string) =>
          c.toLowerCase().includes("email") || c.toLowerCase().includes("name"),
      )
    ) {
      headers = csvData[0];
      dataToProcess = csvData.slice(1, 6);
    } else {
      dataToProcess = csvData.slice(0, 5);
    }

    const useMock = !process.env.GEMINI_API_KEY;
    const modelId = typeof model === "string" ? model : "gemini-1.5-pro";

    // ── Create a Campaign row if user is signed in ─────────────────────
    let campaign: { id: string } | null = null;
    let userId: string | null = null;

    if (session?.user?.email) {
      const dbUser = await prisma.user.findUnique({
        where: { email: session.user.email },
      });
      if (dbUser) {
        userId = dbUser.id;
        campaign = await prisma.campaign.create({
          data: {
            userId: dbUser.id,
            name: campaignName || `Campaign ${new Date().toLocaleDateString()}`,
            prompt,
            model: modelId,
            status: "generating",
          },
        });
      }
    }

    // ── Generate emails ────────────────────────────────────────────────
    const results: { original: string[]; generated: string }[] = [];

    for (let i = 0; i < dataToProcess.length; i++) {
      const row = dataToProcess[i];
      const contextData =
        headers.length > 0
          ? headers.map((h, idx) => `${h}: ${row[idx] || "N/A"}`).join(", ")
          : row.join(", ");

      let generated = "";

      if (useMock) {
        generated = `(Mock) Hi ${row[0] || "there"},\n\n${prompt}\n\nContext: ${contextData}`;
      } else {
        const aiModel = genAI.getGenerativeModel({ model: modelId });
        const aiPrompt = `You are an expert sales copywriter.\nBase prompt: "${prompt}"\nRecipient data: ${contextData}\n\nWrite a personalized cold email. Output only the email body, no markdown, no extra commentary.`;
        const result = await aiModel.generateContent(aiPrompt);
        generated = result.response.text().trim();

        // Log token usage per user
        if (userId) {
          const estimatedTokens = Math.round(
            (aiPrompt.length + generated.length) / 4,
          );
          await prisma.geminiUsage.create({
            data: {
              userId,
              campaignId: campaign?.id,
              tokensUsed: estimatedTokens,
              model: modelId,
            },
          });
        }
      }

      // Persist each EmailDraft
      if (campaign) {
        const emailIdx = headers.findIndex((h) =>
          h.toLowerCase().includes("email"),
        );
        await prisma.emailDraft.create({
          data: {
            campaignId: campaign.id,
            recipientEmail: emailIdx >= 0 ? row[emailIdx] : row[0] || "unknown",
            recipientData: JSON.stringify(
              Object.fromEntries(headers.map((h, idx) => [h, row[idx] ?? ""])),
            ),
            generatedText: generated,
          },
        });
      }

      results.push({ original: row, generated });
    }

    // Mark campaign status
    if (campaign) {
      await prisma.campaign.update({
        where: { id: campaign.id },
        data: { status: "completed" },
      });
    }

    return NextResponse.json({ results, campaignId: campaign?.id ?? null });
  } catch (error) {
    console.error("API error:", error);
    return NextResponse.json(
      { error: "Failed to process request" },
      { status: 500 },
    );
  }
}
