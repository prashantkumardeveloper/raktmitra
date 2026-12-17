export interface DonorRankingCandidate {
  donorId: string;
  distanceKm: number;
  isAvailable: boolean;
  isExactBloodMatch: boolean;
  historicalResponseRate: number; // 0..1
  recentDeclinesCount: number;
  hourOfDay: number; // 0..23
}

export interface RankedDonorResult {
  donorId: string;
  score: number;
  modelName: string;
  breakdown: {
    proximityScore: number;
    availabilityScore: number;
    exactMatchBonus: number;
    responseHistoryScore: number;
  };
}

export interface DonorResponsePredictor {
  readonly modelName: string;
  predictScore(candidate: DonorRankingCandidate): number;
}

/**
 * Transparent MVP Rule-Based Baseline Ranker.
 * Deterministic, interpretable, and used as the baseline benchmark before adopting any ML model.
 */
export class RuleBasedDonorRanker implements DonorResponsePredictor {
  readonly modelName = 'rule-based-v1';

  scoreWithBreakdown(candidate: DonorRankingCandidate): RankedDonorResult {
    const proximityScore = Math.max(0, 1 - candidate.distanceKm / 50) * 0.5;
    const availabilityScore = candidate.isAvailable ? 0.25 : 0;
    const exactMatchBonus = candidate.isExactBloodMatch ? 0.15 : 0.05;
    const responseHistoryScore =
      Math.max(0, Math.min(1, candidate.historicalResponseRate)) * 0.1 -
      Math.min(0.05, candidate.recentDeclinesCount * 0.01);

    const score = Number(
      Math.max(
        0,
        Math.min(1, proximityScore + availabilityScore + exactMatchBonus + responseHistoryScore),
      ).toFixed(4),
    );

    return {
      donorId: candidate.donorId,
      score,
      modelName: this.modelName,
      breakdown: {
        proximityScore: Number(proximityScore.toFixed(4)),
        availabilityScore,
        exactMatchBonus,
        responseHistoryScore: Number(responseHistoryScore.toFixed(4)),
      },
    };
  }

  predictScore(candidate: DonorRankingCandidate): number {
    return this.scoreWithBreakdown(candidate).score;
  }
}

export interface LogisticRegressionWeights {
  intercept: number;
  distanceKm: number;
  isAvailable: number;
  historicalResponseRate: number;
  nightHourPenalty: number;
}

/**
 * Extensible future predictor interface (e.g., Logistic Regression trained on anonymized response outcomes).
 * Must be evaluated against RuleBasedDonorRanker via evaluatePredictorAgainstBaseline before production adoption.
 */
export class LogisticRegressionPredictor implements DonorResponsePredictor {
  readonly modelName = 'logistic-regression-candidate';

  constructor(private readonly weights: LogisticRegressionWeights) {}

  predictScore(candidate: DonorRankingCandidate): number {
    const isNightHour = candidate.hourOfDay < 6 || candidate.hourOfDay >= 23 ? 1 : 0;
    const z =
      this.weights.intercept +
      this.weights.distanceKm * candidate.distanceKm +
      this.weights.isAvailable * (candidate.isAvailable ? 1 : 0) +
      this.weights.historicalResponseRate * candidate.historicalResponseRate +
      this.weights.nightHourPenalty * isNightHour;
    const probability = 1 / (1 + Math.exp(-z));
    return Number(probability.toFixed(4));
  }
}

export interface ModelEvaluationSample {
  candidate: DonorRankingCandidate;
  respondedPositive: boolean;
}

export interface BaselineEvaluationReport {
  candidateModel: string;
  baselineModel: string;
  candidateAccuracy: number;
  baselineAccuracy: number;
  passesBaselineGate: boolean;
}

export function evaluatePredictorAgainstBaseline(
  predictor: DonorResponsePredictor,
  samples: ModelEvaluationSample[],
  baseline: DonorResponsePredictor = new RuleBasedDonorRanker(),
): BaselineEvaluationReport {
  if (samples.length === 0) {
    return {
      candidateModel: predictor.modelName,
      baselineModel: baseline.modelName,
      candidateAccuracy: 0,
      baselineAccuracy: 0,
      passesBaselineGate: false,
    };
  }

  let candidateHits = 0;
  let baselineHits = 0;
  for (const sample of samples) {
    const candidatePred = predictor.predictScore(sample.candidate) >= 0.5;
    const baselinePred = baseline.predictScore(sample.candidate) >= 0.5;
    if (candidatePred === sample.respondedPositive) candidateHits += 1;
    if (baselinePred === sample.respondedPositive) baselineHits += 1;
  }

  const candidateAccuracy = Number((candidateHits / samples.length).toFixed(4));
  const baselineAccuracy = Number((baselineHits / samples.length).toFixed(4));

  return {
    candidateModel: predictor.modelName,
    baselineModel: baseline.modelName,
    candidateAccuracy,
    baselineAccuracy,
    passesBaselineGate: candidateAccuracy >= baselineAccuracy,
  };
}
