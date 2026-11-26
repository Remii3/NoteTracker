import { Toast as ToastPrimitive } from "@base-ui/react/toast";

export type ToastType = "success" | "info" | "warning" | "error" | "loading";
export type ToastData = { type?: ToastType };

export const toast = ToastPrimitive.createToastManager<ToastData>();
export const createToastManager = ToastPrimitive.createToastManager;
export const useToastManager = ToastPrimitive.useToastManager;
