import { message } from 'antd';
import type { IpcResponse } from '@shared/types';

export async function unwrap<T>(promise: Promise<IpcResponse<T>>): Promise<T> {
  const res = await promise;
  if (!res.ok) {
    const err = res.error || '未知错误';
    message.error(err);
    throw new Error(err);
  }
  return res.data as T;
}

export async function tryUnwrap<T>(promise: Promise<IpcResponse<T>>): Promise<T | null> {
  const res = await promise;
  if (!res.ok) return null;
  return (res.data ?? null) as T | null;
}

export const api = window.api;
