import type { NextAuthConfig } from "next-auth";

/**
 * Edge-safe Auth.js config (no Prisma / bcrypt) shared by middleware and the full config in lib/auth.ts.
 */
export const authConfig = {
  pages: { signIn: "/login" },
  session: { strategy: "jwt" },
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const isPublic = pathname === "/" || pathname.startsWith("/login") || pathname.startsWith("/api/auth");
      if (isPublic) return true;
      return !!auth?.user;
    },
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.avatarColor = (user as { avatarColor?: string }).avatarColor;
      }
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      session.user.avatarColor = (token.avatarColor as string | undefined) ?? "#12B886";
      return session;
    },
  },
} satisfies NextAuthConfig;
