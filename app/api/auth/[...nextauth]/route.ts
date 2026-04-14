import NextAuth from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import { PrismaAdapter } from "@next-auth/prisma-adapter";
import { prisma } from "@/lib/prisma";

const handler = NextAuth({
  adapter: PrismaAdapter(prisma),
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
      authorization: {
        params: {
          prompt: "consent",
          access_type: "offline",
          response_type: "code",
          scope: [
            "openid",
            "email",
            "profile",
            "https://www.googleapis.com/auth/gmail.send",
          ].join(" "),
        },
      },
    }),
  ],
  session: {
    strategy: "jwt", // Keep using JWT so we can store accessToken in session
  },
  callbacks: {
    async jwt({ token, account }) {
      // On first sign-in, account is populated — store the tokens
      if (account) {
        token.accessToken = account.access_token;
        token.refreshToken = account.refresh_token;
        token.email = token.email;
      }
      return token;
    },
    async session({ session, token }) {
      // Expose tokens and db user id to the frontend session
      (session as any).accessToken = token.accessToken;
      (session as any).refreshToken = token.refreshToken;
      (session as any).userId = token.sub; // Prisma user.id
      return session;
    },
  },
  pages: {
    signIn: "/auth/signin",
  },
  debug: true,
  logger: {
    error(code, metadata) {
      console.error("❌ NextAuth Error:", code, metadata);
    },
    warn(code) {
      console.warn("⚠️ NextAuth Warning:", code);
    },
    debug(code, metadata) {
      console.log("🛠️ NextAuth Debug:", code, metadata);
    },
  },
});

export { handler as GET, handler as POST };
