export interface ThreadsImage { url: string; width?: number; height?: number; altText: string | null }
export interface ThreadsVideo { url: string; width?: number; height?: number; thumbnail: string | null; hasAudio: boolean | null }
export interface ThreadsPost {
  id: string; code: string; url: string; text: string; takenAt: number; date: string | null;
  likes: number | null; replies: number | null; reposts: number | null; quotes: number | null; isReply: boolean;
  author: { id: string; username: string; name: string | null; verified: boolean; avatar: string | null };
  media: { images: ThreadsImage[]; videos: ThreadsVideo[] };
}
export interface ThreadsProfile {
  id: string; username: string; name: string | null; biography: string; followers: number; verified: boolean;
  private: boolean; links: string[]; avatar: string | null; url: string;
}
export interface Options { timeout?: number; userAgent?: string }

export class ThreadsError extends Error { status?: number }
export function parsePostUrl(input: string): { username: string | null; code: string };
export function shortcodeToId(code: string): string;
export function idToShortcode(id: string | bigint): string;
export function getPost(urlOrCode: string, options?: Options): Promise<ThreadsPost>;
export function getMedia(urlOrCode: string, options?: Options): Promise<{ postId: string; images: ThreadsImage[]; videos: ThreadsVideo[] }>;
export function getVideo(urlOrCode: string, options?: Options): Promise<ThreadsVideo & { postId: string; all: ThreadsVideo[] }>;
export function getProfile(username: string, options?: Options): Promise<ThreadsProfile>;
export function getUserPosts(username: string, options?: Options): Promise<ThreadsPost[]>;
export function getProfilePicture(username: string, options?: Options): Promise<{ username: string; avatar: string | null }>;
export function getEmbedHtml(urlOrCode: string): string;
