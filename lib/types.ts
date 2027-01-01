export interface UserOut {
  id: number;
  username: string;
  display_name: string;
  created_at: string;
}

export interface TokenOut {
  access_token: string;
  token_type: string;
  user: UserOut;
}

export interface UserRegister {
  username: string;
  display_name: string;
  password: string;
}

export interface UserLogin {
  username: string;
  password: string;
}

export interface RoomCreate {
  name: string;
  member_ids: number[];
}

export interface RoomOut {
  id: number;
  name: string | null;
  is_direct: boolean;
  created_at: string;
  members: UserOut[];
}

export interface MessageOut {
  id: number;
  room_id: number;
  sender_id: number;
  sender_username: string | null;
  sender_display_name: string | null;
  message_type: string;
  content: string | null;
  image_url: string | null;
  created_at: string;
  /** Client-only optimistic state */
  _pending?: boolean;
  _failed?: boolean;
  _clientId?: string;
}

export interface ImageUploadOut {
  filename: string;
  image_url: string;
}

export type ConnectionState = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected';
