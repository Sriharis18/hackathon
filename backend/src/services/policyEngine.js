const { pool } = require('../config/database');
const policyModel = require('../models/policyModel');

async function evaluatePolicies({
  category = 'General Request',
  amount = 0,
  vendorName = '',
  quotesCount = 0,
  requesterDeptId = null,
  description = '',
  connection = pool,
} = {}) {
  const policies = await policyModel.findAll(true, connection);
  const [vendors] = await connection.query('SELECT * FROM vendors ORDER BY id ASC');
  const approvedVendorNames = vendors
    .filter((v) => v.approval_status === 'approved')
    .map((v) => v.vendor_name);

  const numericAmount = Number(amount || 0);
  const numericQuotes = Number(quotesCount || 0);
  const lowerDesc = `${description} ${vendorName}`.toLowerCase();

  const evaluatedDecisions = [];
  const requiredDepartments = new Set(['Reporting Manager']);
  let maxEscalationHours = 48;
  let blockedReason = null;

  // Lookup vendor record
  const matchedVendor = vendorName
    ? vendors.find((v) => v.vendor_name.toLowerCase() === vendorName.trim().toLowerCase())
    : null;

  // Lookup requesting department remaining Q4 budget
  let deptBudget = null;
  if (requesterDeptId) {
    const [dRows] = await connection.query('SELECT * FROM departments WHERE id = ? LIMIT 1', [requesterDeptId]);
    deptBudget = dRows[0] || null;
  }

  // Check 7-day split purchase aggregation (P-05)
  let prior7DaySpend = 0;
  let prior7DayCount = 0;
  if (requesterDeptId && vendorName) {
    const [splitRows] = await connection.query(
      `SELECT COUNT(*) AS cnt, COALESCE(SUM(r.requested_amount), 0) AS total_amt
       FROM requests r
       JOIN users u ON r.requester_id = u.id
       WHERE u.department_id = ?
         AND LOWER(r.vendor_name) = LOWER(?)
         AND r.current_status != 'Rejected'
         AND r.submitted_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)`,
      [requesterDeptId, vendorName]
    );
    prior7DayCount = Number(splitRows[0]?.cnt || 0);
    prior7DaySpend = Number(splitRows[0]?.total_amt || 0);
  }
  const combined7DayAmount = numericAmount + prior7DaySpend;

  for (const pol of policies) {
    const appliesToCategory =
      pol.policy_category === 'All' ||
      pol.policy_category.split(',').map((s) => s.trim()).includes(category) ||
      (pol.condition_type === 'vendor_approved' && Boolean(vendorName));
    if (!appliesToCategory) continue;

    let triggered = false;
    let resultStatus = 'Passed';
    let requiredAction = 'None';
    let reason = pol.explanation || pol.policy_description;
    const threshold = Number(pol.condition_value || 0);

    switch (pol.condition_type) {
      case 'always': {
        triggered = true;
        resultStatus = 'Required';
        requiredAction = pol.required_department_name
          ? `${pol.required_department_name} review`
          : 'Manager / Separation of Duties check';
        if (pol.required_department_name) requiredDepartments.add(pol.required_department_name);
        break;
      }

      case 'amount_below_or_equal': {
        if (combined7DayAmount <= threshold) {
          triggered = true;
          resultStatus = 'Required';
          requiredAction = 'Line Manager approval';
        }
        break;
      }

      case 'amount_above': {
        if (combined7DayAmount > threshold) {
          triggered = true;
          resultStatus = 'Required';
          const deptLabel = pol.required_department_name || 'Department Head';
          requiredAction = `${deptLabel} approval required`;
          reason = `${deptLabel} approval required. Reason: ${prior7DayCount > 0 ? `Combined 7-day amount ₹${combined7DayAmount.toLocaleString('en-IN')}` : `Amount ₹${numericAmount.toLocaleString('en-IN')}`} exceeds threshold ₹${threshold.toLocaleString('en-IN')}.`;
          if (pol.required_department_name) requiredDepartments.add(pol.required_department_name);
        }
        break;
      }

      case 'quote_check': {
        if (numericAmount > 200000) {
          triggered = true;
          const ok = numericQuotes >= 3;
          resultStatus = ok ? 'Passed' : 'Flagged (3 Quotes Required)';
          requiredAction = ok ? 'Quotes attached' : 'Procurement must verify 3 written quotes';
          reason = ok
            ? `3+ written quotes verified for spend above ₹2,00,000.`
            : `Spend ₹${numericAmount.toLocaleString('en-IN')} exceeds ₹2,00,000; P-02 requires at least 3 written quotes (${numericQuotes} provided).`;
          requiredDepartments.add('Procurement');
        } else if (numericAmount > 50000) {
          triggered = true;
          const ok = numericQuotes >= 2;
          resultStatus = ok ? 'Passed' : 'Flagged (2 Quotes Required)';
          requiredAction = ok ? 'Quotes attached' : 'Procurement must verify 2 written quotes';
          reason = ok
            ? `2+ written quotes verified for spend above ₹50,000.`
            : `Spend ₹${numericAmount.toLocaleString('en-IN')} exceeds ₹50,000; P-02 requires at least 2 written quotes (${numericQuotes} provided).`;
          requiredDepartments.add('Procurement');
        }
        break;
      }

      case 'vendor_approved': {
        const needsVendorCheck = ['Purchase Request', 'Office Equipment', 'Software Access', 'IT Support'].includes(category) || Boolean(vendorName);
        if (!needsVendorCheck) break;
        triggered = true;

        if (matchedVendor?.approval_status === 'blacklisted') {
          resultStatus = 'Blocked (Blacklisted Vendor)';
          requiredAction = 'Reject & notify Procurement';
          reason = `Vendor "${matchedVendor.vendor_name}" is BLACKLISTED (${matchedVendor.notes || 'compliance violation'}). Must not be used under P-03.`;
          blockedReason = reason;
          requiredDepartments.add('Procurement');
        } else if (matchedVendor?.approval_status === 'pending_onboarding') {
          resultStatus = 'Blocked (Onboarding Incomplete)';
          requiredAction = 'Complete GST/PAN/Bank onboarding first';
          reason = `Vendor "${matchedVendor.vendor_name}" is pending onboarding (${matchedVendor.notes || 'Documents incomplete'}).`;
          blockedReason = reason;
          requiredDepartments.add('Procurement');
          requiredDepartments.add('Finance');
        } else if (vendorName && !matchedVendor) {
          resultStatus = 'Flagged (New Vendor Onboarding)';
          requiredAction = 'GST, PAN, bank proof + Procurement & Finance approval';
          reason = `Vendor "${vendorName}" is not in approved registry; requires P-03 onboarding before any PO.`;
          requiredDepartments.add('Procurement');
          requiredDepartments.add('Finance');
        } else {
          const needsItSec =
            category === 'Software Access' ||
            (matchedVendor?.notes || '').toLowerCase().includes('security') ||
            /\b(hr data|employee data|customer data|analytics|saas)\b/.test(lowerDesc);
          if (needsItSec) {
            resultStatus = 'IT Security Required';
            requiredAction = 'IT security review before approval';
            reason = `Software/vendor (${vendorName || category}) processes employee/customer data; P-03 requires IT security review.`;
            requiredDepartments.add('IT');
          } else {
            resultStatus = 'Passed';
            requiredAction = 'Procurement verification';
            reason = `Vendor "${vendorName || 'Approved Vendor'}" is approved in registry.`;
          }
        }
        break;
      }

      case 'budget_check': {
        if (deptBudget && numericAmount > 0) {
          triggered = true;
          const remaining = Number(deptBudget.remaining_budget || 0);
          if (numericAmount > remaining) {
            resultStatus = 'Flagged (Budget Exceeded)';
            requiredAction = 'Written exception from Finance Head required';
            reason = `Spend ₹${numericAmount.toLocaleString('en-IN')} exceeds ${deptBudget.department_name} remaining Q4 budget (₹${remaining.toLocaleString('en-IN')}). Requires Finance Head written exception (P-04).`;
            requiredDepartments.add('Finance');
          } else {
            resultStatus = 'Passed';
            requiredAction = 'Within department budget';
            reason = `Spend ₹${numericAmount.toLocaleString('en-IN')} fits within ${deptBudget.department_name} remaining budget (₹${remaining.toLocaleString('en-IN')}).`;
          }
        }
        break;
      }

      case 'split_check': {
        if (prior7DayCount > 0 && numericAmount > 0) {
          triggered = true;
          resultStatus = 'Flagged (Split Purchase)';
          requiredAction = 'Aggregate 7-day vendor spend for limit check';
          reason = `${deptBudget?.department_name || 'Department'} already placed ${prior7DayCount} request(s) totaling ₹${prior7DaySpend.toLocaleString('en-IN')} with "${vendorName}" within 7 days (Combined: ₹${combined7DayAmount.toLocaleString('en-IN')}). Flagged under P-05.`;
          requiredDepartments.add('Finance');
        }
        break;
      }

      case 'sla_breach': {
        maxEscalationHours = Math.max(maxEscalationHours, pol.escalation_hours || 48);
        continue;
      }

      default:
        break;
    }

    if (triggered) {
      maxEscalationHours = Math.max(maxEscalationHours, pol.escalation_hours || 48);
      evaluatedDecisions.push({
        policyId: pol.policy_code,
        policyName: pol.policy_name,
        policyDescription: pol.policy_description,
        evaluatedCondition: `${pol.condition_type} (${pol.condition_value || 'N/A'})`,
        status: resultStatus,
        result: resultStatus,
        requiredAction,
        reason,
        requiredDepartment: pol.required_department_name || 'Reporting Manager',
        escalationHours: pol.escalation_hours || 48,
      });
    }
  }

  if (['Leave Request', 'HR Request'].includes(category)) {
    requiredDepartments.add('HR');
  }
  if (['Travel Request', 'Office Equipment', 'General Request'].includes(category)) {
    requiredDepartments.add('Operations');
  }

  let riskLevel = 'Low';
  if (blockedReason) riskLevel = 'Critical (Blacklisted Vendor — Blocked)';
  else if (numericAmount > 500000) riskLevel = 'High (Director Authorisation Required)';
  else if (numericAmount > 100000 || evaluatedDecisions.some((d) => d.result.includes('Flagged'))) {
    riskLevel = 'High (Finance / Policy Exception Triggered)';
  } else if (numericAmount > 25000) riskLevel = 'Medium (Department Head & Quote Check)';

  return {
    riskLevel,
    escalationHours: maxEscalationHours,
    requiredDepartments: Array.from(requiredDepartments),
    policyDecisions: evaluatedDecisions,
    approvedVendors: approvedVendorNames,
    blockedReason,
    combined7DayAmount,
  };
}

module.exports = {
  evaluatePolicies,
};
