import axios, { type AxiosRequestConfig } from 'axios';

export const axiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
});

export const customInstance = <T>(config: AxiosRequestConfig, options?: AxiosRequestConfig): Promise<T> => {
  const controller = new AbortController();
  const promise = axiosInstance({ ...config, ...options, signal: controller.signal }).then(({ data }) => data);

  // @ts-expect-error orval reads this to support query cancellation
  promise.cancel = () => controller.abort();

  return promise;
};

export default customInstance;
