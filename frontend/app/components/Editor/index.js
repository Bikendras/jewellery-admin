import React, { useMemo } from "react";
import dynamic from "next/dynamic";
import { message } from "antd";

import "react-quill/dist/quill.snow.css";

const ReactQuill = dynamic(() => import("react-quill"), { ssr: false });

import { MAX_IMAGE_UPLOAD_BYTES, MAX_IMAGE_UPLOAD_LABEL } from "../../../util/uploadLimits";

const maxFileSize = MAX_IMAGE_UPLOAD_BYTES;

function toBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result);
    reader.onerror = (error) => reject(error);
  });
}

const Default = ({ value = "", form, fieldName = "description" }) => {
  const modules = useMemo(() => {
    const imageHandler = function imageHandler() {
      const input = document.createElement("input");
      input.setAttribute("type", "file");
      input.setAttribute("accept", "image/*");
      input.click();

      input.onchange = async () => {
        const file = input.files && input.files[0];
        if (!file) return;

        if (file.size > maxFileSize) {
          message.error(`File should be less than ${MAX_IMAGE_UPLOAD_LABEL}`);
          return;
        }

        try {
          const base64 = await toBase64(file);
          const quill = this.quill;
          const range = quill.getSelection(true) || { index: quill.getLength() };
          quill.insertEmbed(range.index, "image", base64, "user");
          quill.setSelection(range.index + 1, 0);
        } catch (e) {
          message.warn("File upload failed");
        }
      };
    };

    return {
      toolbar: {
        container: [
          [{ size: [] }],
          [{ header: [1, 2, 3, 4, 5, 6, false] }],
          ["bold", "italic", "underline", "strike"],
          [{ color: [] }, { background: [] }],
          [{ align: [] }],
          [{ list: "ordered" }, { list: "bullet" }],
          [{ indent: "-1" }, { indent: "+1" }],
          ["blockquote", "code-block"],
          ["link", "image"],
          ["clean"],
        ],
        handlers: {
          image: imageHandler,
        },
      },
      clipboard: {
        matchVisual: false,
      },
    };
  }, []);

  const formats = useMemo(
    () => [
      "header",
      "size",
      "bold",
      "italic",
      "underline",
      "strike",
      "color",
      "background",
      "align",
      "list",
      "indent",
      "blockquote",
      "code-block",
      "link",
      "image",
    ],
    []
  );

  return (
    <div className="w-full">
      <ReactQuill
        theme="snow"
        value={value || ""}
        modules={modules}
        formats={formats}
        onChange={(html) => {
          if (Array.isArray(fieldName)) {
            form.setFieldValue(fieldName, html);
            return;
          }
          const formData = form.getFieldsValue();
          formData[fieldName] = html;
          form.setFieldsValue(formData);
        }}
      />
      <style jsx global>{`
        .ql-toolbar.ql-snow {
          border-radius: 6px 6px 0 0;
          border-color: #e5e7eb;
          background: #fff;
        }
        .ql-container.ql-snow {
          border-radius: 0 0 6px 6px;
          border-color: #e5e7eb;
          background: #fff;
        }
        .ql-editor {
          min-height: 140px;
          padding: 12px 14px;
        }
      `}</style>
    </div>
  );
};

export default Default;
