import { API_SCOPES, WEBHOOK_EVENTS } from "./keys";

/** OpenAPI-3.1-Beschreibung der öffentlichen REST-API v1 (Quelle für /api/v1/openapi.json). */
export function openApiSpec(serverUrl: string) {
  const ref = (n: string) => ({ $ref: `#/components/schemas/${n}` });
  const err = { description: "Error", content: { "application/json": { schema: ref("Error") } } };
  const listOf = (n: string) => ({
    description: "List", content: { "application/json": { schema: { type: "object", properties: { data: { type: "array", items: ref(n) }, has_more: { type: "boolean" }, next_offset: { type: ["integer", "null"] } } } } },
  });
  const one = (n: string, description = "OK") => ({ description, content: { "application/json": { schema: { type: "object", properties: { data: ref(n) } } } } });
  const page = [
    { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 25 } },
    { name: "offset", in: "query", schema: { type: "integer", minimum: 0, maximum: 10000, default: 0 } },
  ];
  const idParam = { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } };
  const common = { 401: err, 403: err, 429: err };
  const body = (n: string) => ({ required: true, content: { "application/json": { schema: ref(n) } } });
  return {
    openapi: "3.1.0",
    info: {
      title: "A-I-1 by VYRON API", version: "1.0.0",
      description: "REST API v1. Authentifizierung per Bearer-API-Schlüssel (Einstellungen → API & Webhooks). Rate-Limit je Schlüssel und Minute (Header X-RateLimit-*). Testschlüssel (vyr_test_…) sehen und erzeugen ausschließlich Demo-Daten. Gesundheitsdaten (Check-ins, Messwerte, Ernährung, Training, Fotos, Anamnese) sind über die API nicht verfügbar.",
    },
    servers: [{ url: `${serverUrl}/api/v1` }],
    security: [{ bearer: [] }],
    components: {
      securitySchemes: { bearer: { type: "http", scheme: "bearer", description: `Scopes: ${API_SCOPES.join(", ")}` } },
      schemas: {
        Error: { type: "object", properties: { error: { type: "object", properties: { code: { type: "string" }, message: { type: "string" } } } } },
        Client: { type: "object", properties: {
          id: { type: "string", format: "uuid" }, client_number: { type: "integer" }, first_name: { type: "string" }, last_name: { type: ["string", "null"] },
          email: { type: ["string", "null"] }, phone: { type: ["string", "null"] }, status: { type: "string" }, tags: { type: "array", items: { type: "string" } },
          coaching_start: { type: ["string", "null"], format: "date" }, coaching_end: { type: ["string", "null"], format: "date" },
          created_at: { type: "string", format: "date-time" }, updated_at: { type: "string", format: "date-time" } } },
        ClientCreate: { type: "object", required: ["first_name"], additionalProperties: false, properties: {
          first_name: { type: "string", maxLength: 80 }, last_name: { type: "string", maxLength: 80 }, email: { type: "string", format: "email" }, phone: { type: "string", maxLength: 40 },
          tags: { type: "array", items: { type: "string", maxLength: 40 }, maxItems: 20 }, status: { enum: ["prospect", "onboarding", "active", "paused", "completed"], default: "prospect" },
          coaching_start: { type: "string", format: "date" } } },
        ClientUpdate: { type: "object", additionalProperties: false, properties: {
          first_name: { type: "string" }, last_name: { type: "string" }, email: { type: "string", format: "email" }, phone: { type: "string" },
          tags: { type: "array", items: { type: "string" } }, status: { enum: ["prospect", "onboarding", "active", "paused", "completed"] },
          coaching_start: { type: "string", format: "date" }, coaching_end: { type: ["string", "null"], format: "date" } } },
        Appointment: { type: "object", properties: {
          id: { type: "string", format: "uuid" }, title: { type: ["string", "null"] }, kind: { type: "string" }, client_id: { type: ["string", "null"], format: "uuid" },
          starts_at: { type: "string", format: "date-time" }, ends_at: { type: "string", format: "date-time" }, status: { type: "string" }, location: { type: ["string", "null"] } } },
        Task: { type: "object", properties: {
          id: { type: "string", format: "uuid" }, title: { type: "string" }, client_id: { type: ["string", "null"], format: "uuid" }, status: { enum: ["open", "in_progress", "done", "cancelled"] },
          priority: { enum: ["low", "normal", "high"] }, due_at: { type: ["string", "null"], format: "date-time" }, completed_at: { type: ["string", "null"], format: "date-time" } } },
        TaskCreate: { type: "object", required: ["title"], additionalProperties: false, properties: {
          title: { type: "string", maxLength: 200 }, description: { type: "string", maxLength: 4000 }, client_id: { type: "string", format: "uuid" },
          due_at: { type: "string", format: "date-time" }, priority: { enum: ["low", "normal", "high"] } } },
        TaskUpdate: { type: "object", additionalProperties: false, properties: {
          status: { enum: ["open", "in_progress", "done", "cancelled"] }, title: { type: "string" }, due_at: { type: ["string", "null"], format: "date-time" }, priority: { enum: ["low", "normal", "high"] } } },
        Lead: { type: "object", properties: {
          id: { type: "string", format: "uuid" }, first_name: { type: "string" }, last_name: { type: ["string", "null"] }, email: { type: ["string", "null"] },
          phone: { type: ["string", "null"] }, status: { type: "string" }, source: { type: ["string", "null"] }, converted_client_id: { type: ["string", "null"] } } },
        Group: { type: "object", properties: {
          id: { type: "string", format: "uuid" }, name: { type: "string" }, description: { type: ["string", "null"] }, client_ids: { type: "array", items: { type: "string", format: "uuid" } } } },
        WebhookEvent: { type: "object", description: "Signatur im Header X-Vyron-Signature: t=<unix>,v1=<hex HMAC-SHA256(secret, \"<t>.<raw body>\")>",
          properties: { id: { type: "string", format: "uuid" }, type: { enum: ["ping", ...WEBHOOK_EVENTS] }, api_version: { const: "1" }, created_at: { type: "string", format: "date-time" }, livemode: { type: "boolean" }, data: { type: "object" } } },
      },
    },
    paths: {
      "/me": { get: { summary: "Key info / connection test", responses: { 200: { description: "OK" }, ...common } } },
      "/clients": {
        get: { summary: "List clients", description: "Scope clients:read", parameters: [...page, { name: "status", in: "query", schema: { type: "string" } }, { name: "email", in: "query", schema: { type: "string" } }, { name: "updated_since", in: "query", schema: { type: "string", format: "date-time" } }], responses: { 200: listOf("Client"), ...common } },
        post: { summary: "Create client", description: "Scope clients:write", requestBody: body("ClientCreate"), responses: { 201: one("Client", "Created"), 409: err, 422: err, ...common } },
      },
      "/clients/{id}": {
        get: { summary: "Get client", parameters: [idParam], responses: { 200: one("Client"), 404: err, ...common } },
        patch: { summary: "Update client", description: "Scope clients:write", parameters: [idParam], requestBody: body("ClientUpdate"), responses: { 200: one("Client"), 404: err, 422: err, ...common } },
      },
      "/appointments": { get: { summary: "List appointments", description: "Scope appointments:read", parameters: [...page, { name: "from", in: "query", schema: { type: "string", format: "date-time" } }, { name: "to", in: "query", schema: { type: "string", format: "date-time" } }], responses: { 200: listOf("Appointment"), ...common } } },
      "/tasks": {
        get: { summary: "List team tasks", description: "Scope tasks:read", parameters: [...page, { name: "status", in: "query", schema: { type: "string" } }], responses: { 200: listOf("Task"), ...common } },
        post: { summary: "Create team task", description: "Scope tasks:write", requestBody: body("TaskCreate"), responses: { 201: one("Task", "Created"), 422: err, ...common } },
      },
      "/tasks/{id}": { patch: { summary: "Update task", description: "Scope tasks:write", parameters: [idParam], requestBody: body("TaskUpdate"), responses: { 200: one("Task"), 404: err, 422: err, ...common } } },
      "/leads": { get: { summary: "List leads (contact data only)", description: "Scope leads:read", parameters: page, responses: { 200: listOf("Lead"), ...common } } },
      "/groups": { get: { summary: "List client groups", description: "Scope groups:read", parameters: page, responses: { 200: listOf("Group"), ...common } } },
    },
    webhooks: Object.fromEntries(["ping", ...WEBHOOK_EVENTS].map((e) => [e, { post: { summary: e, requestBody: body("WebhookEvent"), responses: { 200: { description: "2xx = delivered" } } } }])),
  };
}
