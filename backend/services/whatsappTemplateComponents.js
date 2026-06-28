/**
 * Builds Cloud API `template.components` from Meta template definition + customer row.
 * @see https://developers.facebook.com/docs/whatsapp/cloud-api/guides/send-message-templates
 */

function nonEmptyText(primary, fallback) {
  const a =
    primary != null && String(primary).trim() !== ""
      ? String(primary).trim()
      : "";
  if (a) return a;
  const b =
    fallback != null && String(fallback).trim() !== ""
      ? String(fallback).trim()
      : "";
  if (b) return b;
  return "-";
}

function normalizeBodyExamples(example) {
  const bt = example?.body_text;
  if (!bt || !Array.isArray(bt)) return [];
  if (bt.length && Array.isArray(bt[0])) return bt[0].map((x) => String(x ?? ""));
  return bt.map((x) => String(x ?? ""));
}

function normalizeHeaderTextExamples(example) {
  const ht = example?.header_text;
  if (!ht || !Array.isArray(ht)) return [];
  if (ht.length && Array.isArray(ht[0])) return ht[0].map((x) => String(x ?? ""));
  return ht.map((x) => String(x ?? ""));
}

function isNamedBodyComponent(comp) {
  const fmt = String(comp.parameter_format || "").toLowerCase();
  if (fmt === "named") return true;
  const named = comp.example?.body_text_named_params;
  return Array.isArray(named) && named.length > 0;
}

function textForNamedParam(paramName, example, customer) {
  const key = String(paramName || "").toLowerCase();
  const ex = example != null ? String(example) : "";
  const c = customer || {};
  if (
    ["name", "customer_name", "full_name", "first_name", "username"].includes(key)
  ) {
    return nonEmptyText(c.name, ex);
  }
  return nonEmptyText(null, ex);
}

function buildBodyParameters(comp, customer) {
  const bodyText = comp.text || "";

  if (isNamedBodyComponent(comp)) {
    const named = comp.example.body_text_named_params;
    return named.map((p) => ({
      type: "text",
      parameter_name: p.param_name,
      text: textForNamedParam(p.param_name, p.example, customer),
    }));
  }

  const examples = normalizeBodyExamples(comp.example);
  const parameters = [];
  const re = /\{\{(\d+)\}\}/g;
  let m;
  while ((m = re.exec(bodyText)) !== null) {
    const slot = parseInt(m[1], 10);
    const exampleVal = examples[slot - 1] ?? examples[parameters.length] ?? "";
    const text =
      slot === 1
        ? nonEmptyText(customer?.name, exampleVal)
        : nonEmptyText(null, exampleVal);
    parameters.push({ type: "text", text });
  }

  return parameters;
}

function buildHeaderComponent(comp, customer) {
  const format = comp.format;

  if (format === "IMAGE") {
    const link = comp.example?.header_handle?.[0];
    if (!link) return null;
    return {
      type: "header",
      parameters: [{ type: "image", image: { link } }],
    };
  }

  if (format === "VIDEO") {
    const link = comp.example?.header_handle?.[0];
    if (!link) return null;
    return {
      type: "header",
      parameters: [{ type: "video", video: { link } }],
    };
  }

  if (format === "DOCUMENT") {
    const link = comp.example?.header_handle?.[0];
    if (!link) return null;
    const filename =
      comp.example?.header_filename?.[0] || comp.filename || "document.pdf";
    return {
      type: "header",
      parameters: [
        {
          type: "document",
          document: { link, filename: String(filename) },
        },
      ],
    };
  }

  if (format === "TEXT" && comp.text && /\{\{\d+\}\}/.test(comp.text)) {
    const examples = normalizeHeaderTextExamples(comp.example);
    const parameters = [];
    const re = /\{\{(\d+)\}\}/g;
    let m;
    while ((m = re.exec(comp.text)) !== null) {
      const slot = parseInt(m[1], 10);
      const exampleVal =
        examples[slot - 1] ?? examples[parameters.length] ?? "";
      const text =
        slot === 1
          ? nonEmptyText(customer?.name, exampleVal)
          : nonEmptyText(null, exampleVal);
      parameters.push({ type: "text", text });
    }
    if (parameters.length === 0) return null;
    return { type: "header", parameters };
  }

  return null;
}

function dynamicUrlSuffix(button) {
  const url = button.url || "";
  const m = url.match(/\{\{([^}]+)\}\}/);
  if (!m) return null;

  let exampleFull = "";
  const ex = button.example;
  if (Array.isArray(ex)) {
    exampleFull = ex[0] || "";
  } else if (ex && Array.isArray(ex.body_text)) {
    exampleFull = ex.body_text[0] || "";
  } else if (ex && Array.isArray(ex.parameters)) {
    const p = ex.parameters[0];
    exampleFull = p?.text || p || "";
  }

  const base = url.replace(/\{\{[^}]+\}\}/g, "");
  if (exampleFull && base && String(exampleFull).startsWith(base)) {
    return String(exampleFull).slice(base.length);
  }
  if (exampleFull && url.includes("{{")) {
    return String(exampleFull).replace(base, "") || String(exampleFull);
  }
  return String(exampleFull || "");
}

/**
 * @param {object[]} templateComponents - `components` from Graph message_templates
 * @param {object} customer - customer doc (name, etc.)
 * @returns {object[]} Cloud API template.components
 */
export function buildTemplateComponents(templateComponents, customer) {
  if (!templateComponents || !Array.isArray(templateComponents)) return [];

  const components = [];

  for (const comp of templateComponents) {
    if (comp.type === "HEADER") {
      const header = buildHeaderComponent(comp, customer);
      if (header) components.push(header);
    } else if (comp.type === "BODY") {
      const parameters = buildBodyParameters(comp, customer);
      if (parameters.length > 0) {
        components.push({ type: "body", parameters });
      }
    } else if (comp.type === "BUTTONS") {
      const buttons = comp.buttons || [];
      buttons.forEach((button, idx) => {
        if (button.type === "URL" && /\{\{[^}]+\}\}/.test(button.url || "")) {
          const suffix = dynamicUrlSuffix(button);
          components.push({
            type: "button",
            sub_type: "url",
            index: String(idx),
            parameters: [{ type: "text", text: nonEmptyText(suffix, "x") }],
          });
        }
      });
    }
  }

  return components;
}
