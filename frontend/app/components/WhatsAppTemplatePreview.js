import React from "react";
import { Typography } from "antd";

const { Text } = Typography;

function getBodyComponent(template) {
  return (template?.components || []).find((c) => c?.type === "BODY") || null;
}

function getButtonsComponent(template) {
  return (template?.components || []).find((c) => c?.type === "BUTTONS") || null;
}

export function buildPreviewText(bodyComponent) {
  if (!bodyComponent?.text) return "";

  let text = String(bodyComponent.text);
  const positionalExamples = Array.isArray(bodyComponent?.example?.body_text)
    ? bodyComponent.example.body_text[0] || []
    : [];

  text = text.replace(/\{\{\s*(\d+)\s*\}\}/g, (_m, num) => {
    const idx = Number(num) - 1;
    const exampleValue = positionalExamples?.[idx];
    if (exampleValue != null && String(exampleValue).trim() !== "") {
      return String(exampleValue);
    }
    return `[value ${num}]`;
  });

  text = text.replace(/\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}/g, (_m, name) => {
    const namedParams = bodyComponent?.example?.body_text_named_params || [];
    const hit = namedParams.find(
      (p) => String(p?.param_name || "").trim().toLowerCase() ===
        String(name).trim().toLowerCase()
    );
    const value = hit?.example;
    if (value != null && String(value).trim() !== "") {
      return String(value);
    }
    return `[${name}]`;
  });

  return text;
}

export default function WhatsAppTemplatePreview({ template }) {
  const bodyComponent = getBodyComponent(template);
  const buttonsComponent = getButtonsComponent(template);
  const previewText = buildPreviewText(bodyComponent);
  const buttons = Array.isArray(buttonsComponent?.buttons)
    ? buttonsComponent.buttons
    : [];

  return (
    <div
      style={{
        background: "#efeae2",
        padding: 20,
        borderRadius: 8,
      }}
    >
      <div
        style={{
          background: "#d9fdd3",
          borderRadius: 10,
          padding: "12px 16px",
          maxWidth: "70%",
          width: "100%",
          marginLeft: "auto",
          boxShadow: "0 1px 1px rgba(0,0,0,0.12)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
            fontSize: 14,
            lineHeight: 1.5,
          }}
        >
          {previewText}
        </div>

        {buttons.length > 0 && (
          <div style={{ marginTop: 8 }}>
            {buttons.map((btn, idx) => (
              <div
                key={`${btn?.type || "button"}-${idx}`}
                style={{
                  borderTop: "1px solid rgba(0,0,0,0.08)",
                  textAlign: "center",
                  padding: "8px 6px",
                  cursor: "pointer",
                  color: "#00a884",
                  fontSize: 13,
                  fontWeight: 500,
                }}
              >
                {btn?.text || "Button"}
              </div>
            ))}
          </div>
        )}

        <div style={{ marginTop: 4, textAlign: "right" }}>
          <Text style={{ fontSize: 11, color: "rgba(0,0,0,0.45)" }}>9:39 AM</Text>
        </div>
      </div>
    </div>
  );
}
