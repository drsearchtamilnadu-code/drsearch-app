import { test } from "node:test";
import assert from "node:assert/strict";
import Anthropic from "@anthropic-ai/sdk";
import { describeAiError } from "../src/ai/errors.js";

const h = new Headers();
const body = (type: string, message: string) => ({ type: "error", error: { type, message } });

test("Claude errors become clear messages, never the key", () => {
  assert.equal(describeAiError(new Anthropic.AuthenticationError(401, body("authentication_error", "invalid x-api-key"), "401", h))?.code, "key_refused");
  assert.equal(describeAiError(new Anthropic.BadRequestError(400, body("invalid_request_error", "Your credit balance is too low to access the Anthropic API."), "400", h))?.code, "no_credit");
  assert.equal(describeAiError(new Anthropic.NotFoundError(404, body("not_found_error", "model: claude-x"), "404", h))?.code, "model_not_found");
  assert.equal(describeAiError(new Anthropic.RateLimitError(429, body("rate_limit_error", "slow down"), "429", h))?.code, "busy");
  assert.equal(describeAiError(new Anthropic.BadRequestError(400, body("invalid_request_error", "bad field"), "400", h))?.code, "api_400");
  assert.equal(describeAiError(new Error("database down")), null);
  assert.equal(describeAiError(new Anthropic.AuthenticationError(401, body("authentication_error", "x"), "401", h))?.status, 503);
});
