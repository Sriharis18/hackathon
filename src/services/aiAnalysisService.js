import { APPROVED_VENDORS } from '../data/constants';

/**
 * Simulated AI Natural Language Request Analyser (Frontend Demo Engine).
 * Uses structured keyword extraction and policy-rule matching.
 * Does NOT connect to an external LLM.
 */
export function analyzeNaturalLanguageRequest(rawText, policies = []) {
  const text = (rawText || '').trim();
  const lower = text.toLowerCase();

  // 1. Extract Amount (supports ₹60,000 | Rs 60000 | 60k | 1.5 lakh)
  let amount = 0;
  const lakhMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:lakh|lac)/);
  const kMatch = lower.match(/(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*k\b/);
  const numMatch = text.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)/i) || text.match(/\b(\d{1,3}(?:,\d{3})+|\d{4,7})\b/);

  if (lakhMatch) {
    amount = Math.round(parseFloat(lakhMatch[1]) * 100000);
  } else if (kMatch) {
    amount = Math.round(parseFloat(kMatch[1]) * 1000);
  } else if (numMatch) {
    amount = Math.round(parseFloat(numMatch[1].replace(/,/g, '')) || 0);
  }

  // 2. Extract Quantity
  let quantity = 1;
  const qtyMatch = lower.match(/\b(\d+)\s*(?:units?|seats?|licenses?|laptops?|chairs?|days?|monitors?|keys?)\b/);
  if (qtyMatch) {
    quantity = Math.max(1, parseInt(qtyMatch[1], 10));
  }

  // 3. Determine Category & Intent
  let category = 'General Request';
  let intent = 'General Internal Operational Request';
  let department = 'Operations';
  let title = text.slice(0, 68) + (text.length > 68 ? '...' : '');

  if (/\b(laptop|macbook|monitor|server|gpu|hardware|mouse|keyboard|workstation|printer|purchase|buy|procure)\b/.test(lower)) {
    category = /\b(chair|desk|ergonomic|furniture|whiteboard|cabinet)\b/.test(lower)
      ? 'Office Equipment'
      : 'Purchase Request';
    intent = category === 'Office Equipment'
      ? 'Workplace Equipment Procurement'
      : 'IT Hardware / Capital Asset Procurement';
    department = 'IT / Procurement';
    if (!amount) amount = 60000;
    if (lower.includes('laptop')) title = `Developer Laptop Procurement (${quantity > 1 ? `${quantity} units` : `₹${amount.toLocaleString('en-IN')}`})`;
    else if (lower.includes('chair')) title = `Ergonomic Office Chair Request`;
  } else if (/\b(software|license|saas|figma|linear|github|jira|notion|aws|slack|zoom|subscription|access)\b/.test(lower)) {
    category = 'Software Access';
    intent = 'Enterprise SaaS License & Access Provisioning';
    department = 'IT';
    if (!amount) amount = 8500;
    title = `Software Access & License Request`;
  } else if (/\b(leave|vacation|pto|sick|holiday|time off|days off)\b/.test(lower)) {
    category = 'Leave Request';
    intent = 'Employee Paid Leave & Coverage Authorisation';
    department = 'HR';
    amount = 0;
    title = `Employee Leave Request (${quantity} day${quantity > 1 ? 's' : ''})`;
  } else if (/\b(travel|flight|hotel|conference|summit|trip|bengaluru|mumbai|delhi|cab)\b/.test(lower)) {
    category = 'Travel Request';
    intent = 'Corporate Travel & Accommodation Approval';
    department = 'Finance / Operations';
    if (!amount) amount = 18500;
    title = `Business Travel & Summit Request`;
  } else if (/\b(reimburse|reimbursement|expense|claim|receipt|invoice|dinner|bill)\b/.test(lower)) {
    category = 'Expense Request';
    intent = 'Employee Expense Reimbursement Verification';
    department = 'Finance';
    if (!amount) amount = 4500;
    title = `Expense Reimbursement Claim`;
  } else if (/\b(vpn|yubikey|password|reset|crash|wifi|network|outlook|support|broken|issue|error)\b/.test(lower)) {
    category = 'IT Support';
    intent = 'Technical Support & Endpoint Security Assistance';
    department = 'IT';
    title = `IT Infrastructure Support Request`;
  } else if (/\b(onboard|onboarding|new hire|badge|payroll|salary|hr|certificate|letter|relocation)\b/.test(lower)) {
    category = 'HR Request';
    intent = 'Human Resources & People Operations Request';
    department = 'HR';
    title = `HR Support & People Operations Request`;
  } else if (/\b(chair|desk|ergonomic|table|monitor stand|headset)\b/.test(lower)) {
    category = 'Office Equipment';
    intent = 'Workplace Ergonomic Equipment Request';
    department = 'Operations / Procurement';
    if (!amount) amount = 15000;
    title = `Office Equipment Request`;
  }

  // 4. Priority Detection
  let priority = 'Medium';
  if (/\b(urgent|asap|immediately|critical|production down|blocked|emergency)\b/.test(lower) || amount >= 100000) {
    priority = 'High';
  }
  if (/\b(critical|outage|security breach)\b/.test(lower) || amount >= 150000) {
    priority = 'Critical';
  }
  if (category === 'Leave Request' && !/\burgent\b/.test(lower)) {
    priority = 'Low';
  }

  // 5. Vendor Extraction
  let vendor = '';
  const matchedVendor = APPROVED_VENDORS.find((v) => lower.includes(v.split(' ')[0].toLowerCase()));
  if (matchedVendor) {
    vendor = matchedVendor;
  } else if (lower.includes('macbook') || lower.includes('apple')) {
    vendor = 'Apple Business Direct';
  } else if (category === 'Purchase Request' || category === 'Office Equipment') {
    vendor = 'Dell Enterprise India';
  }

  // 6. Business Justification Extraction
  let businessJustification = 'Required to support ongoing project delivery and team operational efficiency.';
  const forSplit = text.split(/\bfor\b/i);
  if (forSplit.length > 1) {
    businessJustification = `Requested for ${forSplit.slice(1).join('for').trim().replace(/\.$/, '')}.`;
  }

  // 7. Entities
  const entities = [];
  if (category) entities.push(category);
  if (amount > 0) entities.push(`₹${amount.toLocaleString('en-IN')}`);
  if (quantity > 1) entities.push(`Qty: ${quantity}`);
  if (vendor) entities.push(vendor);
  if (/\b(software development|engineering|audit|security|onboarding|sprint)\b/i.test(text)) {
    const m = text.match(/\b(software development|engineering|audit|security|onboarding|sprint)\b/i);
    if (m) entities.push(m[1]);
  }

  // 8. Policy Evaluation
  const policyEvaluation = evaluatePoliciesForRequest(
    { category, amount, vendor, priority },
    policies
  );

  return {
    title,
    category,
    description: text || 'Structured enterprise workflow request.',
    amount,
    quantity,
    department,
    vendor,
    priority,
    businessJustification,
    intent,
    entities: entities.length ? entities : [category, priority],
    riskLevel: policyEvaluation.riskLevel,
    requiredApprovals: policyEvaluation.requiredDepartments,
    policyDecisions: policyEvaluation.policyDecisions,
    decisionExplanations: policyEvaluation.decisionExplanations,
    isSimulated: true,
  };
}

export function evaluatePoliciesForRequest(requestDraft, policies = []) {
  const { category = 'General Request', amount = 0, vendor = '' } = requestDraft;
  const activePolicies = policies.filter((p) => p.active);

  const policyDecisions = [];
  const decisionExplanations = [];
  const requiredDeptSet = new Set(['Reporting Manager']);

  // POL-001 Manager check
  const polManager = activePolicies.find((p) => p.ruleType === 'approval_threshold');
  if (polManager) {
    policyDecisions.push({
      policyId: polManager.id,
      label: 'Manager Approval',
      status: 'Required',
      reason: polManager.explanation,
    });
    decisionExplanations.push(`Reporting Manager approval is required under ${polManager.id} (${polManager.name}).`);
  }

  // IT check
  const polIT = activePolicies.find((p) => p.ruleType === 'technical_check');
  if (
    polIT &&
    (polIT.categoryScope.includes('All') || polIT.categoryScope.includes(category))
  ) {
    requiredDeptSet.add('IT');
    policyDecisions.push({
      policyId: polIT.id,
      label: 'IT Technical / Security Review',
      status: 'Required',
      reason: polIT.explanation,
    });
    decisionExplanations.push(`IT verification is required because "${category}" involves technical or security compliance (${polIT.id}).`);
  }

  // Vendor & Procurement check
  const polVendor = activePolicies.find((p) => p.ruleType === 'vendor_control');
  const needsProcurement = ['Purchase Request', 'Office Equipment'].includes(category) || (category === 'Software Access' && amount >= 10000);
  if (polVendor && needsProcurement) {
    requiredDeptSet.add('Procurement');
    const isApproved = !vendor || polVendor.approvedVendors.length === 0 || polVendor.approvedVendors.includes(vendor);
    policyDecisions.push({
      policyId: polVendor.id,
      label: 'Approved Vendor Requirement',
      status: isApproved ? 'Must Verify' : 'Flagged (Unapproved Vendor)',
      reason: isApproved
        ? `Procurement must verify vendor quotation and SLA (${vendor || 'vendor TBD'}).`
        : `Selected vendor "${vendor}" is outside Nexora approved vendor directory.`,
    });
    decisionExplanations.push(`Procurement verification is required under ${polVendor.id} to validate approved supplier compliance.`);
  }

  // Finance Budget limit check
  const polFinance = activePolicies.find((p) => p.ruleType === 'budget_limit');
  const financeThreshold = polFinance ? Number(polFinance.thresholdAmount) : 10000;
  if (polFinance && amount > financeThreshold) {
    requiredDeptSet.add('Finance');
    policyDecisions.push({
      policyId: polFinance.id,
      label: `Finance Budget Check (> ₹${financeThreshold.toLocaleString('en-IN')})`,
      status: 'Required',
      reason: `Finance approval is required because ₹${amount.toLocaleString('en-IN')} exceeds the ₹${financeThreshold.toLocaleString('en-IN')} departmental spending limit.`,
    });
    decisionExplanations.push(
      `Finance approval is required because the purchase amount (₹${amount.toLocaleString('en-IN')}) exceeds the department's authorised spending limit of ₹${financeThreshold.toLocaleString('en-IN')}.`
    );
  } else if (polFinance && amount > 0) {
    policyDecisions.push({
      policyId: polFinance.id,
      label: `Budget Limit Check (<= ₹${financeThreshold.toLocaleString('en-IN')})`,
      status: 'Passed',
      reason: `Amount ₹${amount.toLocaleString('en-IN')} is within autonomous limit; separate Finance approval bypassed.`,
    });
  }

  // Executive Threshold check
  const polExec = activePolicies.find((p) => p.ruleType === 'executive_threshold');
  const execThreshold = polExec ? Number(polExec.thresholdAmount) : 50000;
  if (polExec && amount > execThreshold) {
    requiredDeptSet.add('Management');
    policyDecisions.push({
      policyId: polExec.id,
      label: `Senior Management Authorisation (> ₹${execThreshold.toLocaleString('en-IN')})`,
      status: 'Required',
      reason: `Senior Management approval is required because amount exceeds ₹${execThreshold.toLocaleString('en-IN')} threshold.`,
    });
    decisionExplanations.push(
      `Senior Management authorisation is required because ₹${amount.toLocaleString('en-IN')} exceeds the ₹${execThreshold.toLocaleString('en-IN')} executive threshold (${polExec.id}).`
    );
  }

  // Category-specific departments
  if (category === 'Leave Request' || category === 'HR Request') {
    requiredDeptSet.add('HR');
  }
  if (category === 'Travel Request' || category === 'Office Equipment' || category === 'General Request') {
    requiredDeptSet.add('Operations');
  }

  let riskLevel = 'Low';
  if (amount > execThreshold) riskLevel = 'High (Executive Approval Triggered)';
  else if (amount > financeThreshold) riskLevel = 'Medium (Financial Review Triggered)';
  else if (category === 'Software Access' || category === 'IT Support') riskLevel = 'Low-Medium (Security Verification)';

  return {
    riskLevel,
    requiredDepartments: Array.from(requiredDeptSet),
    policyDecisions,
    decisionExplanations,
  };
}
