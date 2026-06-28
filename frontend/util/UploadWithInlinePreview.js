import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Upload, Button, Space } from "antd";
import { CameraOutlined, PlayCircleOutlined } from "@ant-design/icons";
import ImgCrop from "antd-img-crop";
import CameraCaptureModal from "./CameraCaptureModal";
import {
  normalizeUploadFileList,
  optimizeImageForUpload,
  shouldAdjustImage,
} from "./imageFileUtils";

const RECOMMENDED_WIDTH = 400;
const RECOMMENDED_HEIGHT = 300;

const getFileSrc = (file) => {
  if (!file) return "";
  return file.url || (file.originFileObj ? URL.createObjectURL(file.originFileObj) : "");
};

const isVideoFile = (file) => {
  const mime = file?.originFileObj?.type || file?.type || "";
  return mime.startsWith("video/");
};

/**
 * Ant Design Upload with a clickable thumbnail below the trigger.
 * Form.Item should use valuePropName="fileList" and getValueFromEvent for fileList.
 *
 * enableImageAdjust — crop / rotate / zoom (resize) via antd-img-crop for raster images
 * showCamera — webcam capture (desktop) plus native camera on supported mobile browsers
 */
const UploadWithInlinePreview = ({
  fileList,
  onChange,
  onOpenPreview,
  children,
  showUploadList,
  enableImageAdjust = false,
  showCamera = false,
  recommendedWidth = RECOMMENDED_WIDTH,
  recommendedHeight = RECOMMENDED_HEIGHT,
  maxImageBytes = 10 * 1024 * 1024,
  beforeUpload,
  ...uploadProps
}) => {
  const containerRef = useRef(null);
  const nativeCameraInputRef = useRef(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  const list = normalizeUploadFileList(fileList);
  const file = list[0];
  const fileKey = file ? `${file.uid || file.name}-${file.size}` : "";
  const src = useMemo(() => (file ? getFileSrc(file) : ""), [fileKey, file?.url]);
  const isVideo = file ? isVideoFile(file) : false;

  useEffect(() => {
    return () => {
      if (src?.startsWith("blob:")) URL.revokeObjectURL(src);
    };
  }, [src]);

  const openPreview = () => {
    if (file && onOpenPreview) onOpenPreview(file);
  };

  const injectFileIntoUpload = useCallback((capturedFile) => {
    const input = containerRef.current?.querySelector('input[type="file"]');
    if (!input) return;
    const dt = new DataTransfer();
    dt.items.add(capturedFile);
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, []);

  const handleCameraCapture = useCallback(
    (capturedFile) => {
      injectFileIntoUpload(capturedFile);
    },
    [injectFileIntoUpload]
  );

  const handleNativeCameraChange = (e) => {
    const picked = e.target.files?.[0];
    if (picked) {
      injectFileIntoUpload(picked);
    }
    e.target.value = "";
  };

  const combinedBeforeUpload = useCallback(
    async (uploadFile, uploadFileList) => {
      let nextFile = uploadFile;
      if (enableImageAdjust && shouldAdjustImage(uploadFile)) {
        try {
          nextFile = await optimizeImageForUpload(uploadFile, {
            maxWidth: recommendedWidth,
            maxHeight: recommendedHeight,
            maxBytes: maxImageBytes,
          });
        } catch (err) {
          console.warn("Image optimize skipped:", err);
        }
      }
      if (typeof beforeUpload === "function") {
        return beforeUpload(nextFile, uploadFileList);
      }
      return false;
    },
    [
      beforeUpload,
      enableImageAdjust,
      maxImageBytes,
      recommendedHeight,
      recommendedWidth,
    ]
  );

  const aspect = recommendedWidth / recommendedHeight;

  const uploadChildren = showCamera ? (
    <Space wrap>
      {children}
      <Button
        icon={<CameraOutlined />}
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          if (
            typeof navigator !== "undefined" &&
            /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) &&
            nativeCameraInputRef.current
          ) {
            nativeCameraInputRef.current.click();
            return;
          }
          setCameraOpen(true);
        }}
      >
        Camera
      </Button>
    </Space>
  ) : (
    children
  );

  const uploadNode = (
    <Upload
      {...uploadProps}
      beforeUpload={combinedBeforeUpload}
      fileList={list}
      onChange={(info) => {
        if (!onChange) return;
        const nextList = normalizeUploadFileList(info?.fileList);
        onChange({ ...info, fileList: nextList });
      }}
      onPreview={onOpenPreview}
      showUploadList={showUploadList}
    >
      {uploadChildren}
    </Upload>
  );

  const uploadWithCrop = enableImageAdjust ? (
    <ImgCrop
      aspect={aspect}
      rotate
      zoom
      grid
      quality={0.92}
      modalTitle="Adjust image (crop, rotate, resize)"
      modalWidth={720}
      beforeCrop={(cropFile) => shouldAdjustImage(cropFile)}
    >
      {uploadNode}
    </ImgCrop>
  ) : (
    uploadNode
  );

  return (
    <div ref={containerRef}>
      {uploadWithCrop}
      <input
        ref={nativeCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: "none" }}
        onChange={handleNativeCameraChange}
      />
      {file && src ? (
        <div
          role="button"
          tabIndex={0}
          onClick={openPreview}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openPreview();
            }
          }}
          style={{
            marginTop: 8,
            width: 120,
            height: 120,
            border: "1px solid #d9d9d9",
            borderRadius: 4,
            overflow: "hidden",
            cursor: "pointer",
            position: "relative",
            background: "#fafafa",
          }}
          aria-label="Preview uploaded file"
        >
          {isVideo ? (
            <>
              <video
                src={src}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
                muted
              />
              <PlayCircleOutlined
                style={{
                  position: "absolute",
                  top: "50%",
                  left: "50%",
                  transform: "translate(-50%, -50%)",
                  fontSize: 32,
                  color: "rgba(255,255,255,0.9)",
                  pointerEvents: "none",
                }}
              />
            </>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              alt={file.name || "Upload preview"}
              src={src}
              style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
            />
          )}
        </div>
      ) : null}
      {showCamera ? (
        <CameraCaptureModal
          open={cameraOpen}
          onClose={() => setCameraOpen(false)}
          onCapture={handleCameraCapture}
        />
      ) : null}
    </div>
  );
};

export default UploadWithInlinePreview;
