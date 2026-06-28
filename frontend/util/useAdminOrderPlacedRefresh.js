import { useEffect, useRef } from "react";
import { subscribeAdminOrderRefresh } from "./adminRealtimeEvents";

/** Re-run callback when admin receives order-related FCM (placed, cancelled, etc.). */
export default function useAdminOrderPlacedRefresh(onRefresh) {
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  useEffect(() => {
    return subscribeAdminOrderRefresh(() => {
      onRefreshRef.current?.();
    });
  }, []);
}
