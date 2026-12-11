import { EstimatorRates, Customer } from '../types';

export const DEFAULT_ESTIMATOR_RATES: EstimatorRates = {
  LABOR_RATE_COMBINED: 47,
  RETAIL_FACTOR: 1.18,
  SUBSTRATE_DROP: 1.25,
  V_GROOVE_MULT: 1.5,
  CST_MATERIAL_FLAT_ADDER: 2,
  LABOR_PREP_MINS_TIME: 1,
  LABOR_MASK_MINS_TIME: 3,
  LABOR_PEBBLE_MINS_TIME: 3,
  LABOR_GRAIN_MINS_TIME: 4,
  LABOR_PAINT_RATE_TIME: 14,
  MARKUP_HDU: 1.9,
  MARKUP_CEDAR: 2.1,
  DOUBLE_SIDED_MULT_HDU: 0.5,
  DOUBLE_SIDED_MULT_CEDAR: 0.6,
  SANDMASK_COST: 3.75,
  PMS_ADDER: 20,
  VINYL_COST: 3,
  ACM_COST: 4.5,
  EYEBOLT_COST: 9,
  CNC_HDU_SQFT: 6,
  CNC_CEDAR_SQFT: 5.25,
  CNC_DOUBLE_MULT_HDU: 1.5,
  CNC_DOUBLE_MULT_CEDAR: 1.6,
  CST_MATERIAL_DEDUCTION: 0.9,
  HDU_COSTS: {
    "0.75": 8.5,
    "1.0": 10,
    "1.5": 12.3,
    "2.0": 15.7,
    "3.0": 27.06,
    "4.0": 34.54,
  },
  CEDAR_COSTS: {
    "1.5": 35,
    "1.75": 37.5,
  },
};

export const SEED_CUSTOMERS: Customer[] = [
  {
    company: "Apex Signs & Graphics",
    contacts: ["Sarah Jenkins", "Michael Miller"],
    email: "sarah@apexsigns.com",
    terms: "Net 30",
  },
  {
    company: "Palmetto Outdoor Advertising",
    contacts: ["David Vance"],
    email: "d.vance@palmettooutdoor.com",
    terms: "50% down",
  },
  {
    company: "Carolina Architectural Signage",
    contacts: ["Amanda Lee", "Brad Cooper"],
    email: "billing@carolinasignage.net",
    terms: "Net 15",
  },
  {
    company: "Coastal Visual Concepts",
    contacts: ["Robert 'Bob' Sullivan"],
    email: "orders@coastalvisuals.com",
    terms: "50% down",
  },
  {
    company: "Metro Signs & Neon Co.",
    contacts: ["Elena Rostova", "Kevin Davis"],
    email: "elena@metrosigns.org",
    terms: "Net 30",
  },
];
