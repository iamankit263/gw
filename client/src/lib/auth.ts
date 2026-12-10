import { axiosInstance } from '../api/custom-instance';

const STORAGE_KEY = 'accessToken';

export function getAccessToken(): string | null {
  return localStorage.getItem(STORAGE_KEY);
}

export function setAccessToken(token: string): void {
  localStorage.setItem(STORAGE_KEY, token);
  axiosInstance.defaults.headers.common.Authorization = `Bearer ${token}`;
}

export function clearAccessToken(): void {
  localStorage.removeItem(STORAGE_KEY);
  delete axiosInstance.defaults.headers.common.Authorization;
}

const existingToken = getAccessToken();
if (existingToken) {
  setAccessToken(existingToken);
}
