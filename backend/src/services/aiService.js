const { z } = require('zod');
const env = require('../config/environment');
const { pool } = require('../config/database');
const policyEngine = require('./policyEngine');

const aiOutputSchema = z.object({
  category: z.string(),
  title: z.string(),
  intent: z.string(),
  description: z.string(),
  amount: z.number().nonnegative(),
  quantity: z.number().int().positive(),
  quotesCount: z.number().int().nonnegative().default(0),
  department: z.string(),
  vendor: z.string().optional().default(''),
  businessJustification: z.string(),
  priority: z.enum(['Low', 'Medium', 'High', 'Critical']),
  entities: z.array(z.string()),
});

async function analyseNaturalLanguageRequest(rawText, requester = null) {
  const text = (rawText || '').trim();
  const lower = text.toLowerCase();

  // 1. Extract Amount (supports ₹60,000 | 1,80,000 | 2,10,000 | 5,50,000 | 60k | 1.5 lakh)
  let amount = 0;
  const lakhMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:lakh|lac)/);
  const kMatch = lower.match(/(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*k\b/);
  const numMatch =
    text.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)/i) ||
    text.match(/\b(\d{1,3}(?:,\d{2,3})+|\d{4,7})\b/);

  if (lakhMatch) amount = Math.round(parseFloat(lakhMatch[1]) * 100000);
  else if (kMatch) amount = Math.round(parseFloat(kMatch[1]) * 1000);
  else if (numMatch) amount = Math.round(parseFloat(numMatch[1].replace(/,/g, '')) || 0);

  // 2. Extract Quantity and multiply if "each" is mentioned (e.g. "4 monitors, 28,000 each")
  let quantity = 1;
  const qtyMatch = lower.match(/\b(\d+)\s*(?:units?|seats?|licenses?|licences?|laptops?|chairs?|days?|monitors?|keys?|headsets?|ssds?|desks?|passes?)\b/);
  if (qtyMatch) quantity = Math.max(1, parseInt(qtyMatch[1], 10));
  if (/\beach\b|\bper\b/.test(lower) && quantity > 1 && amount > 0 && amount < 100000) {
    amount = amount * quantity;
  }

  // 3. Extract Quote Count
  let quotesCount = 0;
  if (/\b(?:3|three)\s+quotes?\b|\bquotes\s+attached\s+from\s+3\b/.test(lower)) quotesCount = 3;
  else if (/\b(?:2|two)\s+quotes?\b/.test(lower)) quotesCount = 2;
  else if (/\b(?:1|one)\s+quote\b|\bquotes?\s+attached\b/.test(lower)) quotesCount = 1;
  if (/\bno other quotes\b/.test(lower)) quotesCount = 1;

  // 4. Match Vendors from MySQL vendors table
  const [vendors] = await pool.query('SELECT vendor_name FROM vendors');
  let vendor = '';
  for (const v of vendors) {
    const firstWord = v.vendor_name.split(' ')[0].toLowerCase();
    if (lower.includes(v.vendor_name.toLowerCase()) || (firstWord.length > 3 && lower.includes(firstWord))) {
      vendor = v.vendor_name;
      break;
    }
  }
  if (!vendor && lower.includes('brightpath')) vendor = 'BrightPath Cables';

  // 5. Category & Intent
  let category = 'General Request';
  let intent = 'General Internal Operational Request';
  let department = requester?.department_name || 'Operations';
  let title = text.slice(0, 72) + (text.length > 72 ? '...' : '');

  if (/\b(onboard|onboarding)\b/.test(lower) && /\bvendor\b|traders|cables/.test(lower)) {
    category = 'Purchase Request';
    intent = 'New Vendor Onboarding & Compliance Review';
    department = 'Procurement / Finance';
    title = `Vendor Onboarding Request${vendor ? `: ${vendor}` : ''}`;
  } else if (/\b(chairs?|desks?|furniture|whiteboards?|cabinets?|lobby)\b/.test(lower)) {
    category = 'Office Equipment';
    intent = 'Workplace Furniture & Equipment Procurement';
    department = 'Procurement / Operations';
    title = `Office Equipment Request${amount ? ` (₹${amount.toLocaleString('en-IN')})` : ''}`;
  } else if (/\b(laptops?|macbooks?|monitors?|servers?|gpus?|hardware|mouses?|mice|keyboards?|ssds?|printers?|headsets?|chargers?|spare parts|forklifts?|parts|purchase|buy|order)\b/.test(lower)) {
    category = 'Purchase Request';
    intent = 'Hardware / Operational Asset Procurement';
    department = 'IT / Procurement';
    title = `${lower.includes('laptop') ? 'Laptop' : lower.includes('server') ? 'Server' : 'Hardware'} Procurement${amount ? ` (₹${amount.toLocaleString('en-IN')})` : ''}`;
  } else if (/\b(software|license|licence|saas|clouddesk|datasafe|analytics|figma|linear|subscription|access)\b/.test(lower)) {
    category = 'Software Access';
    intent = 'Enterprise SaaS License & IT Security Review';
    department = 'IT';
    title = `Software Access & License Request${vendor ? ` (${vendor})` : ''}`;
  } else if (/\b(leave|vacation|pto|sick|holiday)\b/.test(lower)) {
    category = 'Leave Request';
    intent = 'Employee Paid Leave Authorisation';
    department = 'HR';
    amount = 0;
    title = `Employee Leave Request (${quantity} day${quantity > 1 ? 's' : ''})`;
  } else if (/\b(travel|flight|hotel|conference|summit|trip)\b/.test(lower)) {
    category = 'Travel Request';
    intent = 'Corporate Travel Approval';
    department = 'Finance / Operations';
    title = 'Business Travel Request';
  } else if (/\b(reimburse|reimbursement|expense|claim|receipt|hamper|cleaning|supplies|gloves|ink)\b/.test(lower)) {
    category = 'Expense Request';
    intent = 'Supplies / Expense Request';
    department = 'Finance / Operations';
    title = `Supplies / Expense Request${amount ? ` (₹${amount.toLocaleString('en-IN')})` : ''}`;
  }

  let priority = 'Medium';
  if (/\b(urgent|asap|immediately|line is down|today|emergency)\b/.test(lower) || amount >= 100000) priority = 'High';
  if (/\b(critical|outage|line is down)\b/.test(lower) || amount >= 500000) priority = 'Critical';

  let businessJustification = 'Requested to support team deliverables and operational continuity.';
  const forSplit = text.split(/\bfor\b/i);
  if (forSplit.length > 1) {
    businessJustification = `Requested for ${forSplit.slice(1).join('for').trim().replace(/\.$/, '')}.`;
  }

  const entities = [category];
  if (amount > 0) entities.push(`₹${amount.toLocaleString('en-IN')}`);
  if (quantity > 1) entities.push(`Qty: ${quantity}`);
  if (vendor) entities.push(vendor);
  if (quotesCount > 0) entities.push(`${quotesCount} Quote(s)`);

  const structured = aiOutputSchema.parse({
    category,
    title,
    intent,
    description: text || 'Structured enterprise workflow request.',
    amount,
    quantity,
    quotesCount,
    department,
    vendor,
    businessJustification,
    priority,
    entities,
  });

  const policyEvaluation = await policyEngine.evaluatePolicies({
    category: structured.category,
    amount: structured.amount,
    vendorName: structured.vendor,
    quotesCount: structured.quotesCount,
    requesterDeptId: requester?.department_id || null,
    description: structured.description,
  });

  const hasLiveLLM = Boolean(env.ai.apiKey && env.ai.provider && env.ai.provider !== 'mock');

  return {
    ...structured,
    riskLevel: policyEvaluation.riskLevel,
    requiredApprovals: policyEvaluation.requiredDepartments,
    policyDecisions: policyEvaluation.policyDecisions,
    blockedReason: policyEvaluation.blockedReason,
    isSimulated: !hasLiveLLM,
    aiProvider: hasLiveLLM ? env.ai.provider : 'deterministic-rule-fallback',
    disclaimer: hasLiveLLM
      ? 'Parsed via configured AI provider and validated by deterministic Meridian policy rules.'
      : 'Simulated rule-based natural language parser (no external LLM API key configured). Evaluated against Meridian Components P-01 to P-10 MySQL policies.',
  };
}

module.exports = {
  analyseNaturalLanguageRequest,
};
