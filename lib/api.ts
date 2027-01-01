import type {
  ImageUploadOut,
  MessageOut,
  RoomCreate,
  RoomOut,
  TokenOut,
  UserLogin,
  UserOut,
  UserRegister,
} from './types';

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || 'https://nimi-test.onrender.com'
).replace(/\/+$/, '');

export function buildWsUrl(token: string): string {
  const wsBase = API_BASE_URL.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://');
  return `${wsBase}/ws?token=${encodeURIComponent(token)}`;
}

export function resolveMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^(https?:\/\/|data:|blob:)/i.test(trimmed)) {
    return trimmed;
  }
  return `${API_BASE_URL}/${trimmed.replace(/^\/+/, '')}`;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function parseErrorDetail(payload: unknown, status: number): string {
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    if (typeof record.detail === 'string' && record.detail.trim()) {
      return record.detail;
    }
    if (Array.isArray(record.detail) && record.detail.length > 0) {
      const first = record.detail[0] as Record<string, unknown>;
      if (first && typeof first.msg === 'string') {
        const loc = Array.isArray(first.loc) ? first.loc.slice(-1)[0] : '';
        const fieldMap: Record<string, string> = {
          username: 'نام کاربری',
          display_name: 'نام نمایشی',
          password: 'رمز عبور',
          name: 'نام گروه',
          file: 'فایل تصویر',
        };
        const label = typeof loc === 'string' ? fieldMap[loc] || loc : '';
        return label ? `${label}: ${first.msg}` : first.msg;
      }
    }
    if (typeof record.message === 'string' && record.message.trim()) {
      return record.message;
    }
  }

  if (status === 401) return 'نشست کاربری شما منقضی شده یا نامعتبر است.';
  if (status === 403) return 'شما دسترسی لازم برای این عملیات را ندارید.';
  if (status === 404) return 'مورد درخواستی یافت نشد.';
  if (status === 422) return 'اطلاعات واردشده معتبر نیست.';
  if (status >= 500) return 'خطایی در سرور رخ داد. لطفاً کمی بعد دوباره تلاش کنید.';
  return 'ارتباط با سرور برقرار نشد.';
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
  timeoutMs = 35_000
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const headers = new Headers(options.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });

    let data: unknown = null;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await res.json().catch(() => null);
    } else {
      const text = await res.text().catch(() => '');
      data = text ? { detail: text } : null;
    }

    if (!res.ok) {
      throw new ApiError(parseErrorDetail(data, res.status), res.status);
    }

    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(
        'پاسخ سرور زمان‌بر شد. ممکن است سرور در حال راه‌اندازی باشد، دوباره تلاش کنید.',
        408
      );
    }
    throw new ApiError('خطا در اتصال به سرور. اتصال اینترنت خود را بررسی کنید.', 0);
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  healthCheck(): Promise<{ status?: string; message?: string }> {
    return request('/', { method: 'GET' }, null, 25_000);
  },

  register(payload: UserRegister): Promise<TokenOut> {
    return request<TokenOut>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: UserLogin): Promise<TokenOut> {
    return request<TokenOut>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getMe(token: string): Promise<UserOut> {
    return request<UserOut>('/api/auth/me', { method: 'GET' }, token);
  },

  listUsers(token: string): Promise<UserOut[]> {
    return request<UserOut[]>('/api/auth/users', { method: 'GET' }, token);
  },

  listRooms(token: string): Promise<RoomOut[]> {
    return request<RoomOut[]>('/api/rooms', { method: 'GET' }, token);
  },

  createGroupRoom(token: string, payload: RoomCreate): Promise<RoomOut> {
    return request<RoomOut>(
      '/api/rooms',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    );
  },

  getOrCreateDirectRoom(token: string, targetUserId: number): Promise<RoomOut> {
    return request<RoomOut>(
      `/api/rooms/direct/${targetUserId}`,
      { method: 'POST' },
      token
    );
  },

  getRoomMessages(
    token: string,
    roomId: number,
    skip = 0,
    limit = 50
  ): Promise<MessageOut[]> {
    const params = new URLSearchParams({
      skip: String(skip),
      limit: String(limit),
    });
    return request<MessageOut[]>(
      `/api/rooms/${roomId}/messages?${params.toString()}`,
      { method: 'GET' },
      token
    );
  },

  sendImageMessage(
    token: string,
    roomId: number,
    file: File,
    caption?: string
  ): Promise<MessageOut> {
    const formData = new FormData();
    formData.append('file', file);
    if (caption && caption.trim()) {
      formData.append('caption', caption.trim());
    }
    return request<MessageOut>(
      `/api/rooms/${roomId}/messages/image`,
      {
        method: 'POST',
        body: formData,
      },
      token,
      60_000
    );
  },

  uploadImage(token: string, file: File): Promise<ImageUploadOut> {
    const formData = new FormData();
    formData.append('file', file);
    return request<ImageUploadOut>(
      '/api/upload/image',
      {
        method: 'POST',
        body: formData,
      },
      token,
      60_000
    );
  },
};

export function extractMessageFromWsPayload(payload: unknown): MessageOut | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as Record<string, unknown>;

  const candidate = (
    obj.message && typeof obj.message === 'object'
      ? obj.message
      : obj.data && typeof obj.data === 'object'
        ? obj.data
        : obj
  ) as Record<string, unknown>;

  if (
    typeof candidate.id === 'number' &&
    typeof candidate.room_id === 'number' &&
    typeof candidate.sender_id === 'number' &&
    typeof candidate.created_at === 'string'
  ) {
    return {
      id: candidate.id,
      room_id: candidate.room_id,
      sender_id: candidate.sender_id,
      sender_username:
        typeof candidate.sender_username === 'string' ? candidate.sender_username : null,
      sender_display_name:
        typeof candidate.sender_display_name === 'string'
          ? candidate.sender_display_name
          : null,
      message_type:
        typeof candidate.message_type === 'string'
          ? candidate.message_type
          : candidate.image_url
            ? 'image'
            : 'text',
      content: typeof candidate.content === 'string' ? candidate.content : null,
      image_url: typeof candidate.image_url === 'string' ? candidate.image_url : null,
      created_at: candidate.created_at,
    };
  }

  return null;
}

export function extractWsError(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as Record<string, unknown>;
  if (obj.type === 'error' || obj.status === 'error') {
    if (typeof obj.message === 'string') return obj.message;
    if (typeof obj.detail === 'string') return obj.detail;
    if (typeof obj.error === 'string') return obj.error;
    return 'ارسال پیام ناموفق بود.';
  }
  if (typeof obj.error === 'string' && obj.error.trim()) {
    return obj.error;
  }
  return null;
}
