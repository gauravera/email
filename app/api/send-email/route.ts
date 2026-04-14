import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  try {
    const { to, subject, text, session, draftId } = await req.json();

    if (!session || !session.accessToken || !session.user?.email) {
      return NextResponse.json(
        { error: "Unauthorized — please connect your Gmail account first." },
        { status: 401 },
      );
    }

    const { email } = session.user;
    const { accessToken, refreshToken } = session;

    // Create a Nodemailer OAuth2 transporter using the user's connected Google account
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        type: "OAuth2",
        user: email,
        clientId: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        refreshToken: refreshToken || "",
        accessToken: accessToken,
      },
    });

    const mailOptions = {
      from: `${session.user.name ?? ""} <${email}>`,
      to,
      subject: subject || "Personalized Outreach",
      text,
    };

    const info = await transporter.sendMail(mailOptions);

    // Mark the EmailDraft as sent in the database if a draftId was provided
    if (draftId) {
      await prisma.emailDraft.update({
        where: { id: draftId },
        data: { status: "sent", sentAt: new Date() },
      });
    }

    return NextResponse.json({ success: true, messageId: info.messageId });
  } catch (error: any) {
    console.error("Email send error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to send email" },
      { status: 500 },
    );
  }
}
