import { api } from './client';
import type { Attraction } from './types';
export interface Page<T> {
    total: number;
    items: T[];
    page: number;
    pageSize: number;
}
export interface EditorialStop {
    attractionId: string;
    stayMinutes: number;
    attraction: Attraction;
}
export interface Article {
    id: string;
    title: string;
    summary: string;
    body: string;
    city: string;
    theme: string;
    tags: string[];
    coverKey: string;
    sourceRefs: {
        label: string;
        url: string;
    }[];
    verificationStatus: 'UNVERIFIED';
    status: 'DRAFT' | 'PUBLISHED' | 'HIDDEN';
    version: number;
    updatedAt: string;
    stops: EditorialStop[];
    favorite: boolean;
}
export interface Media {
    id: string;
    url: string;
    mimeType: string;
    bytes: number;
}
export interface Post {
    id: string;
    author: {
        userId: string;
        nickname: string;
    };
    isMine: boolean;
    title: string;
    body: string;
    type: 'STORY' | 'QUESTION';
    topic: string;
    attractionIds: string[];
    media: Media[];
    status: string;
    moderationNote: string;
    createdAt: string;
    updatedAt: string;
    likeCount: number;
    commentCount: number;
    liked: boolean;
    favorite: boolean;
}
export interface Comment {
    id: string;
    postId: string;
    parentId: string | null;
    author: {
        userId: string;
        nickname: string;
    };
    isMine: boolean;
    body: string;
    status: string;
    moderationNote: string;
    createdAt: string;
    updatedAt: string;
}
export interface CommunityProfile {
    role: 'USER' | 'ADMIN';
    restricted: boolean;
    postCount: number;
    favoriteCount: number;
}
export const query = (params: Record<string, string | undefined>) => { const q = new URLSearchParams(); Object.entries(params).forEach(([k, v]) => { if (v)
    q.set(k, v); }); return q.toString(); };
export const contentApi = { articles: (params: Record<string, string | undefined> = {}) => api.get<Page<Article>>('/api/discover?' + query(params)), article: (id: string) => api.get<Article>('/api/discover/' + encodeURIComponent(id)), posts: (params: Record<string, string | undefined> = {}) => api.get<Page<Post>>('/api/community/posts?' + query(params)), post: (id: string) => api.get<Post>('/api/community/posts/' + encodeURIComponent(id)), profile: () => api.get<CommunityProfile>('/api/community/me') };
export const statusLabel = (status: string) => ({ PENDING: '待审核', PUBLISHED: '已发布', REJECTED: '未通过审核', HIDDEN: '已下架', DRAFT: '草稿' }[status] ?? status);
export const messageOf = (error: unknown) => error instanceof Error ? error.message : '暂时无法完成，请稍后重试';
