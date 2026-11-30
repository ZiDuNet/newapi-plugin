// New API provider plugin (Task Plugin API v1): long audio and video
// transcription on the TalentedSoft Shengyun demo service. The vendor answers
// a submitted job once and keeps the result under a task id, so the plugin
// submits on the first request and polls from convertResponse with `next`.

export const meta = {
  apiVersion: 1,
  key: "zidunet_sy-transcribe",
  name: { en: "Shengyun Transcription", zh: "声云长音频转写" },
  description: {
    en: "Long audio and video transcription with timings via the Shengyun demo service.",
    zh: "接入声云长音频与视频转写，返回带时间轴的分段文本。",
  },
  version: "1.0.1",
  // Declared even though the provider part does not require it: the host's
  // plugin options serialise an empty models list as null, and the console
  // reads .length on it.
  models: ["sy-transcribe"],
  author: { name: "ZiDuNet", url: "https://github.com/ZiDuNet" },
  keyHint: {
    en: "Any value: the upstream asks for no key",
    zh: "任意值：上游不需要密钥",
  },
  relay: [
    {
      incoming_path: "/v1/audio/transcriptions",
      upstream_path: "/ajax/video_transcription",
      converter: "plugin",
      models: ["sy-transcribe"],
      auth: { type: "none" },
      pass_through_body_enabled: false,
    },
  ],
};

const FORMATS = { json: true, text: true, verbose_json: true, srt: true, vtt: true };

// The vendor transcodes by container, not by MIME, but it silently produces an
// empty transcript for anything it cannot decode. Accept what it handles and
// refuse the rest up front.
const MEDIA_NAME = /\.(wav|mp3|m4a|aac|flac|ogg|opus|webm|mp4|mov|mkv|avi|m4v|3gp|amr)$/i;
const MEDIA_MIME = /^(audio|video)\/[\w.+-]+$/i;

// The job result lives under a task id for a while. Most clips finish in under
// a second, so the first poll goes out after 1.5 s and the rest every 6 s; give
// up after 28 polls (the host allows 32 `next` requests) so a stuck job fails
// with the id instead of hanging the client forever.
const FIRST_POLL_DELAY_MS = 1500;
const POLL_DELAY_MS = 6000;
const MAX_POLLS = 28;

const SUBMIT_PATH = "/ajax/video_transcription";
const POLL_PATH = "/ajax/check_transcription_result";

function formFile(req) {
  const files = (req.form && req.form.files) || [];
  return files.find((file) => file.field === "file") || null;
}

export function convertRequest(ctx, req) {
  if (!req.form) throw new Error("sy-transcribe serves multipart /v1/audio/transcriptions requests only");
  const file = formFile(req);
  if (!file) throw new Error("the request carries no media part named file");

  const name = String(file.filename || "");
  const mime = String(file.contentType || "");
  if (!MEDIA_NAME.test(name) && !MEDIA_MIME.test(mime)) {
    throw new Error("sy-transcribe reads audio and video files (wav, mp3, m4a, mp4, mov, webm …)");
  }

  const fields = req.form.fields || {};
  const format = String(fields.response_format || "json").trim().toLowerCase();
  if (!FORMATS[format]) {
    throw new Error("sy-transcribe answers json, text, verbose_json, srt or vtt; not " + format);
  }

  return {
    form: {
      fields: { input_type: "file" },
      files: [{ field: "file", from: "file" }],
    },
    state: { format: format, polls: 0 },
  };
}

function fail(status, message, code) {
  return { error: { status: status, message: message, code: code } };
}

function json(resp) {
  const body = typeof resp.body === "string" ? resp.body.trim() : "";
  if (body.charAt(0) !== "{") return null;
  try {
    return JSON.parse(body);
  } catch (err) {
    return null;
  }
}

function poll(taskId, state, delayMs) {
  return {
    next: {
      path: POLL_PATH,
      method: "POST",
      body: "task_id=" + encodeURIComponent(taskId),
      contentType: "application/x-www-form-urlencoded",
      delayMs: delayMs,
    },
    state: state,
  };
}

// Millisecond timings to the shape each output format expects.
function seconds(ms) {
  const value = Number(ms);
  return isFinite(value) && value > 0 ? value / 1000 : 0;
}

function clock(ms, separator) {
  const total = Math.max(0, Math.round(Number(ms) || 0));
  const hours = Math.floor(total / 3600000);
  const minutes = Math.floor((total % 3600000) / 60000);
  const secs = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  const pad = (value, width) => String(value).padStart(width, "0");
  return pad(hours, 2) + ":" + pad(minutes, 2) + ":" + pad(secs, 2) + separator + pad(millis, 3);
}

function cues(transcription) {
  const segments = Array.isArray(transcription.segments) ? transcription.segments : [];
  const spoken = segments.filter((segment) => typeof segment.text === "string" && segment.text.trim() !== "");
  if (spoken.length > 0) return spoken;
  const whole = String(transcription.text || "").trim();
  if (whole === "") return [];
  return [{ s: transcription.s, e: transcription.e, text: whole }];
}

function subtitles(transcription, format) {
  const lines = format === "vtt" ? ["WEBVTT", ""] : [];
  const separator = format === "vtt" ? "." : ",";
  cues(transcription).forEach((cue, index) => {
    if (format === "srt") lines.push(String(index + 1));
    lines.push(clock(cue.s, separator) + " --> " + clock(cue.e, separator));
    lines.push(String(cue.text).trim());
    lines.push("");
  });
  return lines.join("\n");
}

function render(state, transcription) {
  const format = state.format || "json";
  if (format === "text") {
    return { contentType: "text/plain", body: String(transcription.text || "") };
  }
  if (format === "srt" || format === "vtt") {
    return { contentType: format === "vtt" ? "text/vtt" : "application/x-subrip", body: subtitles(transcription, format) };
  }
  const segments = cues(transcription).map((cue, index) => ({
    id: index,
    start: seconds(cue.s),
    end: seconds(cue.e),
    text: String(cue.text).trim(),
  }));
  if (format === "verbose_json") {
    return {
      body: {
        task: "transcribe",
        language: "zh",
        duration: seconds(transcription.e),
        text: String(transcription.text || ""),
        segments: segments,
      },
    };
  }
  return { body: { text: String(transcription.text || "") } };
}

export function convertResponse(ctx, resp) {
  if (resp.status !== 200) {
    return fail(502, "the Shengyun service failed with status " + resp.status, "sy_transcribe_failed");
  }
  const payload = json(resp);
  if (!payload) {
    return fail(
      502,
      "the Shengyun service answered 200 without JSON; check the media file and its fields",
      "sy_transcribe_bad_response",
    );
  }
  if (payload.state !== "Success" || !payload.result) {
    return fail(502, String(payload.msg || "the Shengyun service rejected the job"), "sy_transcribe_failed");
  }

  const state = ctx.state || {};
  const result = payload.result;
  const polls = Number(state.polls) || 0;

  // polls is 0 only for the answer to the submit request: the vendor accepted
  // the job and handed back its id. Poll answers carry a status instead, even
  // the first one, so the two cannot be told apart by the body alone.
  if (polls === 0) {
    if (result.success === false) {
      return fail(502, String(result.message || "the Shengyun service refused the job"), "sy_transcribe_failed");
    }
    if (typeof result.task_id !== "string" || result.task_id === "") {
      return fail(502, "the Shengyun service accepted the job without a task id", "sy_transcribe_bad_response");
    }
    return poll(result.task_id, { format: state.format, polls: 1 }, FIRST_POLL_DELAY_MS);
  }

  const status = String(result.status || "").toLowerCase();
  if (status === "completed") {
    if (!result.transcription) {
      return fail(502, "the Shengyun service reported completion without a transcript", "sy_transcribe_bad_response");
    }
    return render(state, result.transcription);
  }
  if (status.indexOf("fail") >= 0 || status.indexOf("error") >= 0) {
    return fail(502, "the Shengyun transcription job failed: " + status, "sy_transcribe_failed");
  }

  if (polls >= MAX_POLLS) {
    return fail(
      504,
      "the Shengyun job " + String(result.task_id || "") + " is still running after " + MAX_POLLS + " polls; see the plug-in notes on long jobs",
      "sy_transcribe_timeout",
    );
  }
  if (typeof result.task_id !== "string" || result.task_id === "") {
    return fail(502, "the Shengyun service answered without a task id", "sy_transcribe_bad_response");
  }
  return poll(result.task_id, { format: state.format, polls: polls + 1 }, POLL_DELAY_MS);
}

export function convertStreamEvent() {}
