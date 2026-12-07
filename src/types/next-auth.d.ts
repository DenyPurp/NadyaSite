import type { DefaultSession } from "next-auth";
import type { Role } from "@prisma/client";

declare module "next-auth" {
  interface User {
    id: string;
    /** Stable username — used to heal JWT id after DB reseed. */
    login: string;
    role: Role;
    displayName: string;
  }

  interface Session {
    user: {
      id: string;
      login: string;
      role: Role;
      displayName: string;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    login?: string;
    role: Role;
    displayName: string;
  }
}
