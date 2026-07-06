"""
Email / credential notification service for NestMatch.

For the hackathon demo, credentials are printed to the server
terminal and returned in the API response. In production, this
would send a real email via SMTP.
"""

from __future__ import annotations

import smtplib
import os
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from typing import Optional

from utils.logger import get_logger

logger = get_logger("email_service")


def send_welcome_email(
    email: str,
    user_id: str,
    password: str,
    name: str = "User",
) -> dict[str, str]:
    """Send (or display) welcome credentials to the new user.

    If SMTP_EMAIL and SMTP_PASSWORD env vars are set, sends a real
    email. Otherwise, logs the credentials to the terminal.

    Returns:
        Dict with ``status`` and ``message``.
    """
    smtp_email = os.getenv("SMTP_EMAIL", "")
    smtp_password = os.getenv("SMTP_PASSWORD", "")

    # ── Try real email ─────────────────────────────────────────
    if smtp_email and smtp_password:
        try:
            msg = MIMEMultipart("alternative")
            msg["Subject"] = "🏠 Welcome to NestMatch — Your Credentials"
            msg["From"] = smtp_email
            msg["To"] = email

            html = f"""
            <html>
            <body style="font-family: 'Segoe UI', Arial, sans-serif; background: #f4f7fb; padding: 40px;">
              <div style="max-width: 500px; margin: 0 auto; background: white; border-radius: 16px; padding: 40px; box-shadow: 0 4px 20px rgba(0,0,0,0.08);">
                <h1 style="color: #4f46e5; margin-bottom: 8px;">🏠 Welcome to NestMatch!</h1>
                <p style="color: #64748b;">Hi <strong>{name}</strong>, your account has been created successfully.</p>
                <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;">
                <div style="background: #f1f5f9; border-radius: 12px; padding: 20px; margin: 16px 0;">
                  <p style="margin: 4px 0; color: #334155;"><strong>User ID:</strong> <code style="background: #e0e7ff; padding: 2px 8px; border-radius: 4px; color: #4f46e5;">{user_id}</code></p>
                  <p style="margin: 4px 0; color: #334155;"><strong>Password:</strong> <code style="background: #e0e7ff; padding: 2px 8px; border-radius: 4px; color: #4f46e5;">{password}</code></p>
                  <p style="margin: 4px 0; color: #334155;"><strong>Email:</strong> {email}</p>
                </div>
                <p style="color: #94a3b8; font-size: 13px; margin-top: 24px;">
                  Use your email and password to log in. Keep these credentials safe!
                </p>
                <p style="color: #cbd5e1; font-size: 11px; margin-top: 32px; text-align: center;">
                  NestMatch — Privacy-First Flat Search & Co-Seeker Matching
                </p>
              </div>
            </body>
            </html>
            """
            msg.attach(MIMEText(html, "html"))

            with smtplib.SMTP_SSL("smtp.gmail.com", 465) as server:
                server.login(smtp_email, smtp_password)
                server.sendmail(smtp_email, email, msg.as_string())

            logger.info("Welcome email sent to %s", email)
            return {"status": "sent", "message": f"Credentials emailed to {email}"}

        except Exception as exc:
            logger.error("Failed to send email: %s", exc)
            # Fall through to terminal display

    # ── Fallback: terminal display ─────────────────────────────
    logger.info(
        "\n"
        "╔══════════════════════════════════════════════╗\n"
        "║       🏠 NestMatch — New User Created       ║\n"
        "╠══════════════════════════════════════════════╣\n"
        "║  Name:     %-30s  ║\n"
        "║  Email:    %-30s  ║\n"
        "║  User ID:  %-30s  ║\n"
        "║  Password: %-30s  ║\n"
        "╚══════════════════════════════════════════════╝",
        name, email, user_id, password,
    )
    return {
        "status": "displayed",
        "message": "Credentials shown in server terminal (configure SMTP for email delivery).",
    }
