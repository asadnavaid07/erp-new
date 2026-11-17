import os
import smtplib
import threading
import logging
import re
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from typing import Optional, Dict, Any

logger = logging.getLogger("erp_notifications")

# Default configuration from environment with fallbacks
SMTP_SERVER = os.environ.get("SMTP_SERVER", "smtp.gmail.com")
SMTP_PORT = int(os.environ.get("SMTP_PORT", 587))
SMTP_USER = os.environ.get("SMTP_USER", "anwar4501051@cloud.neduet.edu.pk")
SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD", "imujywsgqkjqclww")
NOTIFICATION_RECIPIENT_EMAIL = os.environ.get("NOTIFICATION_RECIPIENT_EMAIL", "anwarajiya254@gmail.com")


def build_professional_email_html(
    event_title: str,
    target_role: str,
    file_number: str,
    stage_name: str,
    priority: str,
    department: str,
    requester_name: str,
    business_purpose: str,
    estimated_amount: Optional[float] = None,
    officer_comments: Optional[str] = None,
    action_url: str = "http://localhost:4178/procurement/approvals"
) -> str:
    """
    Renders an executive, responsive corporate HTML email template for ARG ERP.
    """
    priority_color = "#dc2626" if priority in ["Urgent", "Emergency"] else "#123f91"
    priority_bg = "#fee2e2" if priority in ["Urgent", "Emergency"] else "#eff6ff"
    
    amount_str = f"PKR {estimated_amount:,.2f}" if estimated_amount else "Pending Commercial Sourcing"

    html = f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{event_title}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f1f5f9; padding: 30px 10px;">
    <tr>
      <td align="center">
        <!-- Main Card Container -->
        <table role="presentation" width="100%" style="max-width: 620px; background-color: #ffffff; border-radius: 10px; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); overflow: hidden;">
          
          <!-- Header Bar with ARG ERP Branding -->
          <tr>
            <td style="background: linear-gradient(135deg, #123f91 0%, #1e3a8a 100%); padding: 22px 28px; text-align: left;">
              <div style="font-size: 11px; font-weight: 700; color: #93c5fd; letter-spacing: 1.5px; text-transform: uppercase;">
                ARG GROUP ERP — PROCUREMENT NOTIFICATION
              </div>
              <h1 style="margin: 6px 0 0 0; color: #ffffff; font-size: 20px; font-weight: 700;">
                {event_title}
              </h1>
            </td>
          </tr>

          <!-- Role Banner -->
          <tr>
            <td style="background-color: #f8fafc; padding: 12px 28px; border-bottom: 1px solid #e2e8f0;">
              <table role="presentation" width="100%">
                <tr>
                  <td align="left">
                    <span style="font-size: 11px; color: #64748b; text-transform: uppercase; font-weight: 600;">Target Role:</span>
                    <strong style="font-size: 13px; color: #123f91; margin-left: 6px;">{target_role}</strong>
                  </td>
                  <td align="right">
                    <span style="background-color: {priority_bg}; color: {priority_color}; padding: 3px 9px; border-radius: 12px; font-size: 11px; font-weight: 700; text-transform: uppercase;">
                      {priority} Priority
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Core Details Section -->
          <tr>
            <td style="padding: 24px 28px;">
              <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.5; color: #334155;">
                A workflow status update requires the attention of <strong>{target_role}</strong> in the ARG ERP Procurement Lifecycle.
              </p>

              <!-- Requisition Summary Table -->
              <table role="presentation" width="100%" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; border-collapse: separate; border-spacing: 0; font-size: 13px; margin-bottom: 20px;">
                <tr>
                  <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: #64748b; width: 38%;">Requisition File:</td>
                  <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: 700; color: #123f91;">{file_number}</td>
                </tr>
                <tr>
                  <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: #64748b;">Current Workflow Stage:</td>
                  <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #0f172a;">{stage_name}</td>
                </tr>
                <tr>
                  <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: #64748b;">Department &amp; Requester:</td>
                  <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: #0f172a;">{department} • {requester_name}</td>
                </tr>
                <tr>
                  <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: #64748b;">Estimated Commercial Value:</td>
                  <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: 700; color: #059669;">{amount_str}</td>
                </tr>
                <tr>
                  <td style="padding: 10px 14px; color: #64748b; vertical-align: top;">Business Purpose / Need:</td>
                  <td style="padding: 10px 14px; color: #334155; line-height: 1.4;">{business_purpose}</td>
                </tr>
              </table>

              <!-- Officer Comments / Remarks (If any) -->
              {f'''
              <div style="background-color: #f1f5f9; border-left: 4px solid #123f91; padding: 12px 16px; border-radius: 4px; margin-bottom: 22px;">
                <div style="font-size: 11px; font-weight: 700; color: #475569; text-transform: uppercase; margin-bottom: 4px;">Officer Remarks / Endorsement:</div>
                <div style="font-size: 13px; color: #1e293b; font-style: italic;">"{officer_comments}"</div>
              </div>
              ''' if officer_comments else ''}

              <!-- Action Button -->
              <div style="text-align: center; margin: 24px 0 10px 0;">
                <a href="{action_url}" style="background-color: #123f91; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 6px; font-weight: 700; font-size: 13px; display: inline-block; box-shadow: 0 2px 4px rgba(18, 63, 145, 0.2);">
                  Open ERP Portal &amp; Review File &rarr;
                </a>
              </div>
            </td>
          </tr>

          <!-- Footer Information -->
          <tr>
            <td style="background-color: #f8fafc; padding: 16px 28px; border-top: 1px solid #e2e8f0; text-align: center; font-size: 11px; color: #64748b; line-height: 1.5;">
              This is an automated notification from the <strong>ARG ERP Corporate Governance System</strong>.<br/>
              Notice sent per ARG-SOP-PRC-001 (Procurement Standard Operating Procedure).<br/>
              Target Testing Inbox: <span style="color: #123f91; font-weight: 600;">{NOTIFICATION_RECIPIENT_EMAIL}</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
"""
    return html


def _send_email_worker(subject: str, html_body: str, recipient: str = NOTIFICATION_RECIPIENT_EMAIL):
    """
    Background worker thread function that transmits the email via Google SMTP.
    Runs asynchronously so that API calls are never blocked or slowed down.
    """
    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = f"ARG ERP System <{SMTP_USER}>"
        msg["To"] = recipient

        msg.attach(MIMEText(html_body, "html"))

        server = smtplib.SMTP(SMTP_SERVER, SMTP_PORT, timeout=20)
        server.starttls()
        server.login(SMTP_USER, SMTP_PASSWORD)
        server.sendmail(SMTP_USER, [recipient], msg.as_string())
        server.quit()
        logger.info(f"ARG ERP Notification successfully delivered to {recipient} - Subject: {subject}")
    except Exception as e:
        logger.error(f"Failed to send email notification to {recipient}: {e}", exc_info=True)


def _plain_email_subject(event_title: str) -> str:
    """Return a short, human-readable subject without internal workflow details."""
    title = " ".join(event_title.split()).strip()
    normalized = title.casefold()

    if "system verification" in normalized:
        return "Email Notification Test"
    if "new purchase request" in normalized and "submitted" in normalized:
        return "New Purchase Request Submitted"
    if "resubmitted" in normalized:
        return "Purchase Request Resubmitted"
    if "comparative statement" in normalized:
        return "Purchase Request Ready for Review"
    if "three-way match" in normalized:
        return "Purchase Order Match Complete"
    if "returned" in normalized or "revision" in normalized:
        return "Purchase Request Needs Changes"
    if "reject" in normalized:
        return "Purchase Request Rejected"
    if "ready for po release" in normalized or "po release" in normalized:
        return "Purchase Order Ready for Release"
    if "sourcing required" in normalized:
        return "Purchase Request Ready for Sourcing"
    if any(term in normalized for term in ("required", "scrutiny", "approval stage", "workflow action")):
        return "Action Required: Purchase Request"
    if any(term in normalized for term in ("approved", "clearance completed", "sign-off granted")):
        return "Purchase Request Approved"

    # Keep an unfamiliar event readable while dropping forms, stages, and IDs.
    subject = re.sub(r"\s*\([^)]*\)", "", title)
    subject = re.sub(r"\s+-\s+.*$", "", subject)
    subject = re.sub(r"\b(?:Form|Stage)\s+\d+\b", "", subject, flags=re.IGNORECASE)
    subject = re.sub(r"\s+", " ", subject).strip(" -:.")
    return subject or "ERP Update"


def dispatch_workflow_notification_async(
    event_title: str,
    target_role: str,
    file_number: str,
    stage_name: str,
    priority: str,
    department: str,
    requester_name: str,
    business_purpose: str,
    estimated_amount: Optional[float] = None,
    officer_comments: Optional[str] = None,
    action_url: str = "http://localhost:4178/procurement/approvals",
    recipient: str = NOTIFICATION_RECIPIENT_EMAIL
):
    """
    Prepares and fires the notification in a background thread.
    Returns immediately without blocking the request handler.
    """
    subject = _plain_email_subject(event_title)
    
    html_body = build_professional_email_html(
        event_title=event_title,
        target_role=target_role,
        file_number=file_number,
        stage_name=stage_name,
        priority=priority,
        department=department,
        requester_name=requester_name,
        business_purpose=business_purpose,
        estimated_amount=estimated_amount,
        officer_comments=officer_comments,
        action_url=action_url
    )

    thread = threading.Thread(
        target=_send_email_worker,
        args=(subject, html_body, recipient),
        daemon=True
    )
    thread.start()
