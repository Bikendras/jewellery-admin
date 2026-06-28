import { useEffect, useState } from "react";
import { Modal, Select, Input } from "antd";

const { TextArea } = Input;

export const ADMIN_CANCEL_REASONS = [
  "Out of stock / inventory unavailable",
  "Payment verification failed",
  "Fraudulent or suspicious order",
  "Customer requested cancellation (phone/email)",
  "Undeliverable address",
  "Duplicate order",
  "Unable to fulfill from supplier",
  "Pricing or listing error",
  "Other",
];

export default function CancelOrderReasonModal({
  visible,
  orderNumber,
  confirmLoading,
  onCancel,
  onConfirm,
}) {
  const [step, setStep] = useState("confirm");
  const [cancelReason, setCancelReason] = useState("");
  const [cancelDescription, setCancelDescription] = useState("");
  const [validationError, setValidationError] = useState(null);

  useEffect(() => {
    if (visible) {
      setStep("confirm");
      setCancelReason("");
      setCancelDescription("");
      setValidationError(null);
    }
  }, [visible]);

  const handleOk = () => {
    if (confirmLoading) return;
    if (step === "confirm") {
      setStep("reason");
      return;
    }
    const reason = cancelReason.trim();
    if (!reason) {
      setValidationError("Please select a cancellation reason.");
      return;
    }
    setValidationError(null);
    onConfirm({
      cancelReason: reason,
      cancelDescription: cancelDescription.trim(),
    });
  };

  const handleCancel = () => {
    if (confirmLoading) return;
    if (step === "reason") {
      setStep("confirm");
      setValidationError(null);
      return;
    }
    onCancel();
  };

  return (
    <Modal
      title={step === "confirm" ? "Cancel order" : "Cancellation reason"}
      visible={visible}
      okText={step === "confirm" ? "Continue" : "Cancel order"}
      cancelText={step === "reason" ? "Back" : "Close"}
      confirmLoading={confirmLoading && step === "reason"}
      onCancel={handleCancel}
      onOk={handleOk}
      okButtonProps={{ danger: step === "reason" }}
      destroyOnClose
    >
      {step === "confirm" ? (
        <p>
          Are you sure you want to cancel order{" "}
          <strong>{orderNumber || "this order"}</strong>? This action cannot be
          undone.
        </p>
      ) : (
        <div>
          <div style={{ marginBottom: 16 }}>
            <div style={{ marginBottom: 8 }}>Reason for cancellation</div>
            <Select
              style={{ width: "100%" }}
              placeholder="Select a reason"
              value={cancelReason || undefined}
              onChange={(value) => {
                setCancelReason(value);
                setValidationError(null);
              }}
            >
              {ADMIN_CANCEL_REASONS.map((reason) => (
                <Select.Option key={reason} value={reason}>
                  {reason}
                </Select.Option>
              ))}
            </Select>
            {validationError ? (
              <div style={{ color: "#ff4d4f", marginTop: 8 }}>{validationError}</div>
            ) : null}
          </div>
          <div>
            <div style={{ marginBottom: 8 }}>Additional note (optional)</div>
            <TextArea
              rows={3}
              maxLength={500}
              placeholder="Add any extra details"
              value={cancelDescription}
              onChange={(e) => setCancelDescription(e.target.value)}
            />
          </div>
        </div>
      )}
    </Modal>
  );
}
