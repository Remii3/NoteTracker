interface Env {
  IMAGES: R2Bucket;
  AUTH_RATE_LIMITER: RateLimit;
  WRITE_RATE_LIMITER: RateLimit;
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  SUPABASE_SECRET_KEY: string;
  ALLOWED_ORIGINS: string;
}

type User = { id: string; email: string };

type ImageRow = {
  id: string;
  topic_id: string;
  storage_key: string;
  original_filename: string;
  format: string;
  width: number;
  height: number;
  bytes: number;
  position: number;
};

type GalleryRow = Omit<ImageRow, "position"> & {
  image_position: number;
  topic_title: string;
  topic_slug: string;
  chapter_id: string;
  chapter_title: string;
  chapter_slug: string;
  chapter_total: number;
};

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_UPLOAD_BODY_BYTES = MAX_FILE_BYTES + 64 * 1024;
const MAX_FILENAME_LENGTH = 255;
const ACCOUNT_DELETION_PREFIX = "account-deletions/";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function allowedOrigin(request: Request, env: Env) {
  const origin = request.headers.get("Origin");
  if (!origin) return null;
  const allowed = env.ALLOWED_ORIGINS.split(",").map((item) => item.trim());
  return allowed.includes(origin) ? origin : null;
}

function corsHeaders(request: Request, env: Env) {
  const headers = new Headers({
    "Access-Control-Allow-Headers": "authorization, content-type",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    Vary: "Origin",
  });
  const origin = allowedOrigin(request, env);
  if (origin) headers.set("Access-Control-Allow-Origin", origin);
  return headers;
}

function json(request: Request, env: Env, body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: corsHeaders(request, env),
  });
}

function bearerToken(request: Request) {
  return request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
}

async function authenticate(request: Request, env: Env) {
  const token = bearerToken(request);
  if (!token) return null;
  const response = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: {
      apikey: env.SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${token}`,
    },
  });
  if (!response.ok) return null;
  const value: unknown = await response.json();
  if (
    typeof value !== "object" ||
    value === null ||
    !("id" in value) ||
    typeof value.id !== "string" ||
    !UUID_PATTERN.test(value.id) ||
    !("email" in value) ||
    typeof value.email !== "string" ||
    !value.email
  ) {
    return null;
  }
  return { id: value.id, email: value.email };
}

function isUploadTooLarge(request: Request) {
  const contentLength = request.headers.get("Content-Length");
  if (!contentLength) return false;
  const bytes = Number(contentLength);
  return !Number.isFinite(bytes) || bytes > MAX_UPLOAD_BODY_BYTES;
}

async function databaseRequest(
  request: Request,
  env: Env,
  path: string,
  init?: RequestInit,
) {
  return fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: env.SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${bearerToken(request)}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
}

async function adminDatabaseRequest(
  env: Env,
  path: string,
  init?: RequestInit,
) {
  return fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: env.SUPABASE_SECRET_KEY,
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
}

async function adminAuthRequest(env: Env, path: string, init?: RequestInit) {
  return fetch(`${env.SUPABASE_URL}/auth/v1/${path}`, {
    ...init,
    headers: {
      apikey: env.SUPABASE_SECRET_KEY,
      Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
}

async function deleteUserImages(env: Env, userId: string) {
  const prefix = `${userId}/`;
  while (true) {
    const result = await env.IMAGES.list({ prefix, limit: 1000 });
    if (result.objects.length === 0) return;
    await env.IMAGES.delete(result.objects.map((object) => object.key));
  }
}

async function readBoundedText(request: Request, maxBytes: number) {
  const declaredLength = request.headers.get("Content-Length");
  if (declaredLength) {
    const bytes = Number(declaredLength);
    if (!Number.isFinite(bytes) || bytes > maxBytes) return null;
  }
  if (!request.body) return null;

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytesRead = 0;
  let text = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytesRead += chunk.value.byteLength;
      if (bytesRead > maxBytes) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}

async function reauthenticateForAccountDeletion(
  request: Request,
  env: Env,
  user: User,
) {
  let value: unknown;
  try {
    const body = await readBoundedText(request, 4096);
    if (!body) return false;
    value = JSON.parse(body);
  } catch {
    return false;
  }
  if (
    typeof value !== "object" ||
    value === null ||
    !("currentPassword" in value) ||
    typeof value.currentPassword !== "string" ||
    value.currentPassword.length === 0 ||
    value.currentPassword.length > 72 ||
    !("captchaToken" in value) ||
    typeof value.captchaToken !== "string" ||
    value.captchaToken.length === 0 ||
    value.captchaToken.length > 2048
  ) {
    return false;
  }

  const response = await fetch(
    `${env.SUPABASE_URL}/auth/v1/token?grant_type=password`,
    {
      method: "POST",
      headers: {
        apikey: env.SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${env.SUPABASE_PUBLISHABLE_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: user.email,
        password: value.currentPassword,
        gotrue_meta_security: { captcha_token: value.captchaToken },
      }),
    },
  );
  if (!response.ok) return false;

  const authResult: unknown = await response.json();
  return (
    typeof authResult === "object" &&
    authResult !== null &&
    "user" in authResult &&
    typeof authResult.user === "object" &&
    authResult.user !== null &&
    "id" in authResult.user &&
    authResult.user.id === user.id
  );
}

async function deleteAccount(request: Request, env: Env, user: User) {
  if (!(await reauthenticateForAccountDeletion(request, env, user))) {
    return {
      markerKey: null,
      response: json(request, env, { error: "Reauthentication failed" }, 403),
    };
  }

  const markerKey = `${ACCOUNT_DELETION_PREFIX}${user.id}`;
  await env.IMAGES.put(markerKey, "pending", {
    httpMetadata: { contentType: "text/plain" },
  });

  const response = await adminAuthRequest(env, `admin/users/${user.id}`, {
    method: "DELETE",
    body: JSON.stringify({ should_soft_delete: false }),
  });
  if (!response.ok) {
    await env.IMAGES.delete(markerKey);
    throw new Error("Auth user deletion failed");
  }

  return {
    markerKey,
    response: json(request, env, { success: true, cleanupPending: true }, 202),
  };
}

async function finishDeletedAccountCleanup(
  env: Env,
  userId: string,
  markerKey: string,
) {
  try {
    await env.IMAGES.put(markerKey, "confirmed", {
      httpMetadata: { contentType: "text/plain" },
    });
    await deleteUserImages(env, userId);
    await env.IMAGES.delete(markerKey);
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "Deleted account image cleanup deferred to cron",
        userId,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }
}

async function purgeDeletedAccountImages(env: Env) {
  const result = await env.IMAGES.list({
    prefix: ACCOUNT_DELETION_PREFIX,
    limit: 1000,
  });
  for (const marker of result.objects) {
    const userId = marker.key.slice(ACCOUNT_DELETION_PREFIX.length);
    if (!UUID_PATTERN.test(userId)) {
      await env.IMAGES.delete(marker.key);
      continue;
    }

    const userResponse = await adminAuthRequest(env, `admin/users/${userId}`);
    if (userResponse.ok) {
      await env.IMAGES.delete(marker.key);
      continue;
    }
    if (userResponse.status !== 404) continue;

    await deleteUserImages(env, userId);
    await env.IMAGES.delete(marker.key);
  }
}

function imageResponse(row: ImageRow) {
  return {
    id: row.id,
    topicId: row.topic_id,
    storageKey: row.storage_key,
    originalFilename: row.original_filename,
    format: row.format,
    width: row.width,
    height: row.height,
    bytes: row.bytes,
    position: row.position,
  };
}

async function listGalleryImages(request: Request, env: Env, url: URL) {
  const requestedOffset = Number(url.searchParams.get("offset") ?? 0);
  const requestedLimit = Number(url.searchParams.get("limit") ?? 12);
  const chapterOffset = Number(url.searchParams.get("chapterOffset") ?? 0);
  const chapterLimit = Number(url.searchParams.get("chapterLimit") ?? 6);
  const moduleId = url.searchParams.get("moduleId") ?? "";
  const chapterId = url.searchParams.get("chapterId");
  const sortMode = url.searchParams.get("sort") ?? "manual";
  if (
    !Number.isInteger(requestedOffset) ||
    requestedOffset < 0 ||
    !Number.isInteger(requestedLimit) ||
    requestedLimit < 1 ||
    requestedLimit > 24 ||
    !Number.isInteger(chapterOffset) ||
    chapterOffset < 0 ||
    !Number.isInteger(chapterLimit) ||
    chapterLimit < 1 ||
    chapterLimit > 12 ||
    !UUID_PATTERN.test(moduleId) ||
    (chapterId !== null && !UUID_PATTERN.test(chapterId)) ||
    !["manual", "az", "za", "completed", "incomplete"].includes(sortMode)
  ) {
    return json(request, env, { error: "Invalid pagination" }, 400);
  }

  const queryLimit = requestedLimit + 1;
  const imagesResponse = await databaseRequest(
    request,
    env,
    chapterId
      ? "rpc/get_chapter_gallery_images"
      : "rpc/get_module_gallery_sections",
    {
      method: "POST",
      body: JSON.stringify(
        chapterId
          ? {
              target_module_id: moduleId,
              target_chapter_id: chapterId,
              page_offset: requestedOffset,
              page_limit: queryLimit,
            }
          : {
              target_module_id: moduleId,
              sort_mode: sortMode,
              per_chapter_limit: requestedLimit,
              chapter_offset: chapterOffset,
              chapter_limit: chapterLimit + 1,
              chapter_search: (url.searchParams.get("search") ?? "").trim(),
            },
      ),
    },
  );
  if (!imagesResponse.ok) throw new Error("Gallery image list failed");
  const rows = (await imagesResponse.json()) as GalleryRow[];
  const visibleRows = chapterId ? rows.slice(0, requestedLimit) : rows;
  const mapGalleryRow = (row: GalleryRow) => ({
    ...imageResponse({ ...row, position: row.image_position }),
    topicTitle: row.topic_title,
    topicSlug: row.topic_slug,
    chapterId: row.chapter_id,
    chapterTitle: row.chapter_title,
    chapterSlug: row.chapter_slug,
  });
  if (chapterId) {
    return json(request, env, {
      images: visibleRows.map(mapGalleryRow),
      hasMore: rows.length > requestedLimit,
      total: rows[0]?.chapter_total ?? requestedOffset,
    });
  }
  const sections = new Map<
    string,
    {
      chapterId: string;
      chapterSlug: string;
      chapterTitle: string;
      images: ReturnType<typeof mapGalleryRow>[];
      hasMore: boolean;
      total: number;
    }
  >();
  for (const row of rows) {
    const section = sections.get(row.chapter_id) ?? {
      chapterId: row.chapter_id,
      chapterSlug: row.chapter_slug,
      chapterTitle: row.chapter_title,
      images: [],
      hasMore: row.chapter_total > requestedLimit,
      total: row.chapter_total,
    };
    section.images.push(mapGalleryRow(row));
    sections.set(row.chapter_id, section);
  }
  const sectionList = [...sections.values()];
  return json(request, env, {
    sections: sectionList.slice(0, chapterLimit),
    hasMore: sectionList.length > chapterLimit,
  });
}

async function getImageRow(request: Request, env: Env, imageId: string) {
  const response = await databaseRequest(
    request,
    env,
    `topic_images?select=id,topic_id,storage_key,original_filename,format,width,height,bytes,position&id=eq.${encodeURIComponent(imageId)}&trash_id=is.null`,
  );
  if (!response.ok) throw new Error("Image query failed");
  return ((await response.json()) as ImageRow[])[0] ?? null;
}

async function listImages(request: Request, env: Env, topicId: string) {
  const params = new URL(request.url).searchParams;
  const paginated = params.has("limit") || params.has("offset");
  const offset = Number(params.get("offset") ?? 0);
  const limit = Number(params.get("limit") ?? 8);
  if (
    paginated &&
    (!Number.isSafeInteger(offset) ||
      offset < 0 ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 24)
  )
    return json(request, env, { error: "Invalid pagination" }, 400);
  const response = await databaseRequest(
    request,
    env,
    `topic_images?select=id,topic_id,storage_key,original_filename,format,width,height,bytes,position&topic_id=eq.${encodeURIComponent(topicId)}&trash_id=is.null&order=position.asc,id.asc${paginated ? `&offset=${offset}&limit=${limit}` : ""}`,
    paginated ? { headers: { Prefer: "count=exact" } } : undefined,
  );
  if (!response.ok) throw new Error("Image list failed");
  const rows = (await response.json()) as ImageRow[];
  if (paginated) {
    const count = response.headers.get("content-range")?.split("/")[1];
    if (!count || count === "*" || !Number.isSafeInteger(Number(count)))
      throw new Error("Image count missing");
    const total = Number(count);
    return json(request, env, {
      images: rows.map(imageResponse),
      total,
      hasMore: offset + rows.length < total,
    });
  }
  return json(request, env, { images: rows.map(imageResponse) });
}

async function uploadImage(
  request: Request,
  env: Env,
  user: User,
  topicId: string,
) {
  const topicResponse = await databaseRequest(
    request,
    env,
    `topics?select=id&id=eq.${encodeURIComponent(topicId)}&user_id=eq.${encodeURIComponent(user.id)}&trash_id=is.null`,
  );
  if (!topicResponse.ok) throw new Error("Topic query failed");
  if (((await topicResponse.json()) as Array<{ id: string }>).length === 0) {
    return json(request, env, { error: "Topic not found" }, 404);
  }

  const formData = await request.formData();
  const file = formData.get("file");
  const originalFilename = formData.get("originalFilename");
  const width = Number(formData.get("width"));
  const height = Number(formData.get("height"));
  if (
    !(file instanceof File) ||
    file.type !== "image/webp" ||
    file.size <= 0 ||
    file.size > MAX_FILE_BYTES ||
    typeof originalFilename !== "string" ||
    !originalFilename.trim() ||
    originalFilename.length > MAX_FILENAME_LENGTH ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return json(request, env, { error: "Invalid image" }, 400);
  }

  const imageId = crypto.randomUUID();
  const storageKey = `${user.id}/${topicId}/${imageId}.webp`;
  try {
    await env.IMAGES.put(storageKey, file.stream(), {
      httpMetadata: {
        contentType: "image/webp",
        contentDisposition: "inline",
      },
      customMetadata: { userId: user.id, topicId, imageId },
    });

    const positionResponse = await databaseRequest(
      request,
      env,
      `topic_images?select=position&topic_id=eq.${encodeURIComponent(topicId)}&trash_id=is.null&order=position.desc&limit=1`,
    );
    const latest = positionResponse.ok
      ? ((await positionResponse.json()) as Array<{ position: number }>)[0]
      : null;
    const row = {
      id: imageId,
      topic_id: topicId,
      user_id: user.id,
      storage_key: storageKey,
      original_filename: originalFilename.trim(),
      format: "webp",
      width,
      height,
      bytes: file.size,
      position: (latest?.position ?? 0) + 1000,
    };
    const insertResponse = await databaseRequest(request, env, "topic_images", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(row),
    });
    if (!insertResponse.ok) throw new Error("Image metadata insert failed");
    const inserted = ((await insertResponse.json()) as ImageRow[])[0];
    if (!inserted) throw new Error("Image metadata response was empty");
    return json(request, env, imageResponse(inserted), 201);
  } catch (error) {
    await Promise.allSettled([
      env.IMAGES.delete(storageKey),
      databaseRequest(
        request,
        env,
        `topic_images?id=eq.${encodeURIComponent(imageId)}`,
        { method: "DELETE" },
      ),
    ]);
    throw error;
  }
}

async function serveImage(request: Request, env: Env, imageId: string) {
  const row = await getImageRow(request, env, imageId);
  if (!row) return json(request, env, { error: "Image not found" }, 404);
  const object = await env.IMAGES.get(row.storage_key);
  if (!object) return json(request, env, { error: "Image not found" }, 404);
  const headers = new Headers(corsHeaders(request, env));
  object.writeHttpMetadata(headers);
  headers.set("ETag", object.httpEtag);
  headers.set("Cache-Control", "private, max-age=3600");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(object.body, { headers });
}

async function deleteImage(request: Request, env: Env, imageId: string) {
  const row = await getImageRow(request, env, imageId);
  if (!row) return json(request, env, { error: "Image not found" }, 404);
  const response = await databaseRequest(request, env, "rpc/move_to_trash", {
    method: "POST",
    body: JSON.stringify({ target_type: "image", target_id: imageId }),
  });
  if (!response.ok) throw new Error("Image move to trash failed");
  return json(request, env, { success: true });
}

async function cleanupTrashImages(env: Env, trashId?: string) {
  const response = await adminDatabaseRequest(
    env,
    "trash_image_deletions?select=storage_key&order=created_at,storage_key&limit=1000" +
      (trashId ? `&trash_id=eq.${encodeURIComponent(trashId)}` : ""),
  );
  if (!response.ok) throw new Error("Trash cleanup queue unavailable");
  const keys = ((await response.json()) as { storage_key: string }[]).map(
    (row) => row.storage_key,
  );
  if (!keys.length) return;
  await env.IMAGES.delete(keys);
  const completed = await adminDatabaseRequest(
    env,
    "rpc/complete_trash_image_deletions",
    {
      method: "POST",
      body: JSON.stringify({ deleted_keys: keys }),
    },
  );
  if (!completed.ok) throw new Error("Trash cleanup acknowledgement failed");
}

async function purgeTrash(request: Request, env: Env, trashId: string) {
  // Commit metadata deletion and enqueue image keys in one DB transaction.
  // No R2 objects are removed until restoring those records is impossible.
  const purgeResponse = await databaseRequest(
    request,
    env,
    "rpc/purge_trash_item",
    {
      method: "POST",
      body: JSON.stringify({ target_trash_id: trashId }),
    },
  );
  if (!purgeResponse.ok) {
    const error = (await purgeResponse.json().catch(() => null)) as {
      code?: string;
    } | null;
    const status =
      purgeResponse.status === 401
        ? 401
        : error?.code === "P0001"
          ? 404
          : purgeResponse.status === 403
            ? 403
            : 503;
    return json(request, env, { error: "Trash purge failed" }, status);
  }
  try {
    await cleanupTrashImages(env, trashId);
  } catch {
    // The database commit succeeded; the durable queue is retried by cron.
    console.error(
      JSON.stringify({ message: "Trash image cleanup deferred", trashId }),
    );
  }
  return json(request, env, { success: true });
}

async function purgeExpiredTrash(env: Env) {
  // Retry previous failures even when there are no new expired items.
  await cleanupTrashImages(env);
  const expiredResponse = await adminDatabaseRequest(
    env,
    `trash_items?select=id&purge_after=lte.${encodeURIComponent(new Date().toISOString())}&order=purge_after&limit=100`,
  );
  if (!expiredResponse.ok) throw new Error("Expired trash query failed");
  for (const item of (await expiredResponse.json()) as { id: string }[]) {
    const purgeResponse = await adminDatabaseRequest(
      env,
      "rpc/purge_trash_item",
      {
        method: "POST",
        body: JSON.stringify({ target_trash_id: item.id }),
      },
    );
    if (!purgeResponse.ok)
      console.error(
        JSON.stringify({
          message: "Expired trash purge failed",
          trashId: item.id,
        }),
      );
  }
  await cleanupTrashImages(env);
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: allowedOrigin(request, env) ? 204 : 403,
        headers: corsHeaders(request, env),
      });
    }

    const url = new URL(request.url);
    const galleryMatch = url.pathname === "/images";
    const topicMatch = url.pathname.match(/^\/topics\/([^/]+)\/images$/);
    const imageMatch = url.pathname.match(/^\/images\/([^/]+)$/);
    const trashMatch = url.pathname.match(/^\/trash\/([^/]+)$/);
    const accountMatch = url.pathname === "/account";
    const allowedMethod =
      (galleryMatch && request.method === "GET") ||
      (topicMatch && ["GET", "POST"].includes(request.method)) ||
      (imageMatch && ["GET", "DELETE"].includes(request.method)) ||
      (trashMatch && request.method === "DELETE") ||
      (accountMatch && request.method === "DELETE");
    if (!allowedMethod) return json(request, env, { error: "Not found" }, 404);

    let resourceId = "";
    if (!galleryMatch && !accountMatch) {
      try {
        resourceId = decodeURIComponent(
          (topicMatch ?? imageMatch ?? trashMatch)?.[1] ?? "",
        );
      } catch {
        return json(request, env, { error: "Invalid identifier" }, 400);
      }
      if (!UUID_PATTERN.test(resourceId)) {
        return json(request, env, { error: "Invalid identifier" }, 400);
      }
    }

    if (topicMatch && request.method === "POST" && isUploadTooLarge(request)) {
      return json(request, env, { error: "Image is too large" }, 413);
    }

    try {
      const authKey = request.headers.get("CF-Connecting-IP") ?? "unknown";
      const authLimit = await env.AUTH_RATE_LIMITER.limit({ key: authKey });
      if (!authLimit.success) {
        return json(request, env, { error: "Too many requests" }, 429);
      }
      const user = await authenticate(request, env);
      if (!user) return json(request, env, { error: "Unauthorized" }, 401);

      if (request.method !== "GET") {
        const writeLimit = await env.WRITE_RATE_LIMITER.limit({ key: user.id });
        if (!writeLimit.success) {
          return json(request, env, { error: "Too many requests" }, 429);
        }
      }
      if (galleryMatch) {
        return await listGalleryImages(request, env, url);
      }
      if (trashMatch && request.method === "DELETE") {
        return await purgeTrash(request, env, resourceId);
      }
      if (accountMatch) {
        const deletion = await deleteAccount(request, env, user);
        if (!deletion.markerKey) return deletion.response;
        ctx.waitUntil(
          finishDeletedAccountCleanup(env, user.id, deletion.markerKey),
        );
        return deletion.response;
      }
      if (topicMatch && request.method === "GET") {
        return await listImages(request, env, resourceId);
      }
      if (topicMatch && request.method === "POST") {
        return await uploadImage(request, env, user, resourceId);
      }
      if (imageMatch && request.method === "GET") {
        return await serveImage(request, env, resourceId);
      }
      if (imageMatch && request.method === "DELETE") {
        return await deleteImage(request, env, resourceId);
      }
      return json(request, env, { error: "Not found" }, 404);
    } catch (error) {
      console.error(
        JSON.stringify({
          message: "Topic image operation failed",
          method: request.method,
          path: url.pathname,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
      return json(request, env, { error: "Operation failed" }, 500);
    }
  },
  async scheduled(_controller, env, ctx): Promise<void> {
    ctx.waitUntil(purgeExpiredTrash(env));
    ctx.waitUntil(purgeDeletedAccountImages(env));
  },
} satisfies ExportedHandler<Env>;
