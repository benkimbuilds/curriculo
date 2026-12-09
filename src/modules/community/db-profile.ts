import { eq } from "drizzle-orm";

import { db, type Database } from "@/db";
import { profiles, user } from "@/db/schema";
import { ResourceNotFoundError } from "@/shared/errors";

export interface OwnProfile {
  userId: string;
  accountName: string;
  email: string;
  emailVerified: boolean;
  chosenName: string;
  bio: string;
  githubUsername: string;
  linkedinUrl: string;
  xHandle: string;
  instagramHandle: string;
  showSocialLinks: boolean;
  profileVisible: boolean;
  isMinor: boolean;
}

export async function getOwnProfile(
  userId: string,
  database: Database = db,
): Promise<OwnProfile> {
  const [row] = await database
    .select({
      userId: user.id,
      accountName: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      chosenName: profiles.chosenName,
      bio: profiles.bio,
      githubUsername: profiles.githubUsername,
      linkedinUrl: profiles.linkedinUrl,
      xHandle: profiles.xHandle,
      instagramHandle: profiles.instagramHandle,
      showSocialLinks: profiles.showSocialLinks,
      profileVisible: profiles.profileVisible,
      isMinor: profiles.isMinor,
    })
    .from(user)
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .where(eq(user.id, userId))
    .limit(1);
  if (!row) throw new ResourceNotFoundError("Profile");
  const isMinor = row.isMinor ?? false;
  const profileVisible = isMinor === false && (row.profileVisible ?? false);
  return {
    ...row,
    chosenName: row.chosenName ?? row.accountName,
    bio: row.bio ?? "",
    githubUsername: row.githubUsername ?? "",
    linkedinUrl: row.linkedinUrl ?? "",
    xHandle: row.xHandle ?? "",
    instagramHandle: row.instagramHandle ?? "",
    showSocialLinks: profileVisible && (row.showSocialLinks ?? false),
    profileVisible,
    isMinor,
  };
}
