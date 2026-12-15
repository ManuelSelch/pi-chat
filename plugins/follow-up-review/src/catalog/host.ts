import { createReviewPlugin, type ReviewServices } from "../host/review-host.js";
import { reviewContract } from "../contract.js";

export function createPlugin(services: ReviewServices) {
  return { plugin: createReviewPlugin(services), rpcContracts: [reviewContract] };
}
