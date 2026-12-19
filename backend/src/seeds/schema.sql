CREATE DATABASE IF NOT EXISTS flowpilot_ai CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE flowpilot_ai;

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS historical_cases;
DROP TABLE IF EXISTS revoked_tokens;
DROP TABLE IF EXISTS request_attachments;
DROP TABLE IF EXISTS execution_logs;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS approvals;
DROP TABLE IF EXISTS workflow_tasks;
DROP TABLE IF EXISTS workflows;
DROP TABLE IF EXISTS requests;
DROP TABLE IF EXISTS policies;
DROP TABLE IF EXISTS vendors;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS roles;
DROP TABLE IF EXISTS departments;

SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE departments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  department_name VARCHAR(100) NOT NULL UNIQUE,
  department_code VARCHAR(20) NOT NULL UNIQUE,
  department_description TEXT,
  department_head_id INT NULL,
  backup_head_id INT NULL,
  sla_hours INT NOT NULL DEFAULT 24,
  allocated_budget DECIMAL(14,2) NOT NULL DEFAULT 200000.00,
  spent_budget DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  remaining_budget DECIMAL(14,2) NOT NULL DEFAULT 200000.00,
  budget_limit DECIMAL(14,2) NOT NULL DEFAULT 200000.00,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE roles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  role_name VARCHAR(50) NOT NULL UNIQUE,
  role_description VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id VARCHAR(30) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  department_id INT NOT NULL,
  role_id INT NOT NULL,
  reporting_manager_id INT NULL,
  backup_delegate_id INT NULL,
  is_out_of_office TINYINT(1) NOT NULL DEFAULT 0,
  on_leave_from DATE NULL,
  on_leave_to DATE NULL,
  designation VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NULL,
  profile_image VARCHAR(255) NULL,
  location VARCHAR(100) DEFAULT 'Bengaluru HQ',
  account_status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_department FOREIGN KEY (department_id) REFERENCES departments(id),
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(id),
  CONSTRAINT fk_users_manager FOREIGN KEY (reporting_manager_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_users_backup FOREIGN KEY (backup_delegate_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_users_dept (department_id),
  INDEX idx_users_role (role_id),
  INDEX idx_users_manager (reporting_manager_id)
) ENGINE=InnoDB;

ALTER TABLE departments
  ADD CONSTRAINT fk_departments_head FOREIGN KEY (department_head_id) REFERENCES users(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_departments_backup FOREIGN KEY (backup_head_id) REFERENCES users(id) ON DELETE SET NULL;

CREATE TABLE vendors (
  id INT AUTO_INCREMENT PRIMARY KEY,
  vendor_code VARCHAR(20) NULL UNIQUE,
  vendor_name VARCHAR(150) NOT NULL UNIQUE,
  contact_email VARCHAR(150) NOT NULL,
  vendor_category VARCHAR(100) NOT NULL,
  approval_status ENUM('approved', 'blacklisted', 'pending_onboarding', 'rejected') NOT NULL DEFAULT 'approved',
  notes TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE policies (
  id INT AUTO_INCREMENT PRIMARY KEY,
  policy_code VARCHAR(30) NOT NULL UNIQUE,
  policy_name VARCHAR(150) NOT NULL,
  policy_category VARCHAR(100) NOT NULL DEFAULT 'All',
  policy_description TEXT NOT NULL,
  explanation TEXT NOT NULL,
  condition_type ENUM('always', 'amount_above', 'amount_below_or_equal', 'category_match', 'vendor_approved', 'sla_breach', 'budget_check', 'split_check', 'quote_check') NOT NULL,
  condition_value VARCHAR(255) NULL,
  required_department_id INT NULL,
  required_role_id INT NULL,
  approval_order INT NOT NULL DEFAULT 1,
  reminder_1_hours INT NOT NULL DEFAULT 4,
  reminder_2_hours INT NOT NULL DEFAULT 12,
  auto_reassign_hours INT NOT NULL DEFAULT 24,
  escalation_hours INT NOT NULL DEFAULT 48,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_policies_dept FOREIGN KEY (required_department_id) REFERENCES departments(id) ON DELETE SET NULL,
  CONSTRAINT fk_policies_role FOREIGN KEY (required_role_id) REFERENCES roles(id) ON DELETE SET NULL,
  CONSTRAINT fk_policies_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  request_number VARCHAR(30) NOT NULL UNIQUE,
  requester_id INT NOT NULL,
  request_title VARCHAR(255) NOT NULL,
  request_description TEXT NOT NULL,
  request_category VARCHAR(100) NOT NULL,
  requested_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  quantity INT NOT NULL DEFAULT 1,
  quotes_count INT NOT NULL DEFAULT 0,
  single_source_reason TEXT NULL,
  required_date DATE NULL,
  vendor_name VARCHAR(150) NULL,
  business_justification TEXT NOT NULL,
  priority ENUM('Low', 'Medium', 'High', 'Critical') NOT NULL DEFAULT 'Medium',
  raw_prompt TEXT NULL,
  ai_analysis_json JSON NULL,
  current_status VARCHAR(60) NOT NULL DEFAULT 'Submitted',
  current_department_id INT NULL,
  current_assigned_user_id INT NULL,
  current_workflow_id INT NULL,
  rejection_reason TEXT NULL,
  delay_reason TEXT NULL,
  submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  completed_at TIMESTAMP NULL,
  CONSTRAINT fk_requests_requester FOREIGN KEY (requester_id) REFERENCES users(id),
  CONSTRAINT fk_requests_dept FOREIGN KEY (current_department_id) REFERENCES departments(id) ON DELETE SET NULL,
  CONSTRAINT fk_requests_assignee FOREIGN KEY (current_assigned_user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_requests_requester (requester_id),
  INDEX idx_requests_status (current_status),
  INDEX idx_requests_dept (current_department_id),
  INDEX idx_requests_vendor_time (vendor_name, submitted_at)
) ENGINE=InnoDB;

CREATE TABLE workflows (
  id INT AUTO_INCREMENT PRIMARY KEY,
  request_id INT NOT NULL,
  workflow_name VARCHAR(180) NOT NULL,
  workflow_status ENUM('active', 'completed', 'rejected', 'escalated') NOT NULL DEFAULT 'active',
  current_step INT NOT NULL DEFAULT 1,
  total_steps INT NOT NULL DEFAULT 1,
  started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_workflows_request FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE,
  INDEX idx_workflows_request (request_id)
) ENGINE=InnoDB;

CREATE TABLE workflow_tasks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  workflow_id INT NOT NULL,
  request_id INT NOT NULL,
  department_id INT NOT NULL,
  assigned_user_id INT NULL,
  claimed_by INT NULL,
  claimed_at TIMESTAMP NULL,
  completed_by INT NULL,
  assignment_mode ENUM('assigned', 'department_queue') NOT NULL DEFAULT 'assigned',
  parallel_group VARCHAR(60) NULL,
  task_title VARCHAR(200) NOT NULL,
  task_description TEXT,
  task_order INT NOT NULL,
  task_status ENUM(
    'pending',
    'in_progress',
    'waiting_approval',
    'approved',
    'rejected',
    'completed',
    'delayed',
    'escalated',
    'cancelled',
    'clarification_requested'
  ) NOT NULL DEFAULT 'pending',
  approval_required TINYINT(1) NOT NULL DEFAULT 0,
  policy_reference VARCHAR(50) NULL,
  task_comment TEXT NULL,
  po_number VARCHAR(50) NULL,
  priority ENUM('Low', 'Medium', 'High', 'Critical') NOT NULL DEFAULT 'Medium',
  reminder_level TINYINT NOT NULL DEFAULT 0,
  due_at TIMESTAMP NULL,
  started_at TIMESTAMP NULL,
  reassigned_at TIMESTAMP NULL,
  escalated_at TIMESTAMP NULL,
  completed_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_tasks_workflow FOREIGN KEY (workflow_id) REFERENCES workflows(id) ON DELETE CASCADE,
  CONSTRAINT fk_tasks_request FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE,
  CONSTRAINT fk_tasks_dept FOREIGN KEY (department_id) REFERENCES departments(id),
  CONSTRAINT fk_tasks_user FOREIGN KEY (assigned_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_tasks_claimed_by FOREIGN KEY (claimed_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_tasks_completed_by FOREIGN KEY (completed_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_tasks_req_order (request_id, task_order),
  INDEX idx_tasks_assignee (assigned_user_id, task_status),
  INDEX idx_tasks_dept_status (department_id, task_status),
  INDEX idx_tasks_parallel (request_id, parallel_group)
) ENGINE=InnoDB;

CREATE TABLE approvals (
  id INT AUTO_INCREMENT PRIMARY KEY,
  request_id INT NOT NULL,
  workflow_id INT NOT NULL,
  task_id INT NOT NULL UNIQUE,
  approver_id INT NOT NULL,
  approval_status ENUM('pending', 'approved', 'rejected', 'clarification_requested') NOT NULL DEFAULT 'pending',
  approval_comment TEXT NULL,
  rejection_reason TEXT NULL,
  decided_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_approvals_request FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE,
  CONSTRAINT fk_approvals_workflow FOREIGN KEY (workflow_id) REFERENCES workflows(id) ON DELETE CASCADE,
  CONSTRAINT fk_approvals_task FOREIGN KEY (task_id) REFERENCES workflow_tasks(id) ON DELETE CASCADE,
  CONSTRAINT fk_approvals_user FOREIGN KEY (approver_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  recipient_id INT NOT NULL,
  request_id INT NULL,
  notification_title VARCHAR(200) NOT NULL,
  notification_message TEXT NOT NULL,
  notification_type VARCHAR(80) NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notifications_user FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_notifications_request FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE,
  INDEX idx_notifications_recipient (recipient_id, is_read)
) ENGINE=InnoDB;

CREATE TABLE execution_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  request_id INT NULL,
  workflow_id INT NULL,
  task_id INT NULL,
  performed_by INT NULL,
  action_type VARCHAR(80) NOT NULL,
  action_description TEXT NOT NULL,
  previous_status VARCHAR(60) NULL,
  new_status VARCHAR(60) NULL,
  policy_reference VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_logs_request FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE,
  CONSTRAINT fk_logs_workflow FOREIGN KEY (workflow_id) REFERENCES workflows(id) ON DELETE SET NULL,
  CONSTRAINT fk_logs_task FOREIGN KEY (task_id) REFERENCES workflow_tasks(id) ON DELETE SET NULL,
  CONSTRAINT fk_logs_user FOREIGN KEY (performed_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_logs_request (request_id),
  INDEX idx_logs_created (created_at)
) ENGINE=InnoDB;

CREATE TABLE request_attachments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  request_id INT NOT NULL,
  uploaded_by INT NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_path VARCHAR(500) NOT NULL,
  file_type VARCHAR(100) NOT NULL,
  uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_attachments_request FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE,
  CONSTRAINT fk_attachments_user FOREIGN KEY (uploaded_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE historical_cases (
  id INT AUTO_INCREMENT PRIMARY KEY,
  case_id VARCHAR(20) NOT NULL,
  step_name VARCHAR(80) NOT NULL,
  department_name VARCHAR(80) NOT NULL,
  amount_inr DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  became_ready_at DATETIME NOT NULL,
  work_started_at DATETIME NOT NULL,
  completed_at DATETIME NOT NULL,
  outcome VARCHAR(40) NOT NULL DEFAULT 'done',
  INDEX idx_hist_case (case_id),
  INDEX idx_hist_dept (department_name),
  INDEX idx_hist_step (step_name)
) ENGINE=InnoDB;

CREATE TABLE revoked_tokens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  token_jti VARCHAR(255) NOT NULL UNIQUE,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
