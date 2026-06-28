import { useCallback, useEffect, useRef, useState } from "react";
import { Modal, Button, Space, message } from "antd";
import { CameraOutlined, ReloadOutlined } from "@ant-design/icons";
import { captureFileFromCanvas } from "./imageFileUtils";

const CameraCaptureModal = ({ open, onClose, onCapture }) => {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setReady(false);
  }, []);

  const startStream = useCallback(async () => {
    stopStream();
    if (!navigator.mediaDevices?.getUserMedia) {
      message.error("Camera is not supported in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setReady(true);
    } catch (err) {
      console.error(err);
      message.error("Unable to access camera. Check permissions and try again.");
    }
  }, [stopStream]);

  useEffect(() => {
    if (!open) {
      stopStream();
      return undefined;
    }
    startStream();
    return () => stopStream();
  }, [open, startStream, stopStream]);

  const handleCapture = async () => {
    const video = videoRef.current;
    if (!video || !ready) return;
    setBusy(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth || 1280;
      canvas.height = video.videoHeight || 720;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const file = await captureFileFromCanvas(canvas);
      onCapture?.(file);
      onClose?.();
    } catch (err) {
      console.error(err);
      message.error("Could not capture photo. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Take photo"
      visible={open}
      onCancel={onClose}
      destroyOnClose
      footer={
        <Space>
          <Button icon={<ReloadOutlined />} onClick={startStream} disabled={busy}>
            Restart camera
          </Button>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            type="primary"
            icon={<CameraOutlined />}
            onClick={handleCapture}
            loading={busy}
            disabled={!ready}
          >
            Capture
          </Button>
        </Space>
      }
    >
      <video
        ref={videoRef}
        playsInline
        muted
        style={{
          width: "100%",
          maxHeight: 360,
          background: "#000",
          borderRadius: 4,
          objectFit: "contain",
        }}
      />
    </Modal>
  );
};

export default CameraCaptureModal;
