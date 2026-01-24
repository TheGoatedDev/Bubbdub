import { resend, EMAIL_FROM } from './lib/resend.js';
import { VerificationEmail } from './templates/verification.js';
import { PasswordResetEmail } from './templates/password-reset.js';

export async function sendVerificationEmail(
  email: string,
  verificationUrl: string
): Promise<void> {
  const { error } = await resend.emails.send({
    from: EMAIL_FROM,
    to: email,
    subject: 'Verify your Bubbdub account',
    react: VerificationEmail({ verificationUrl }),
  });

  if (error) {
    console.error('Failed to send verification email:', error);
    throw new Error('Failed to send verification email');
  }
}

export async function sendPasswordResetEmail(
  email: string,
  resetUrl: string
): Promise<void> {
  const { error } = await resend.emails.send({
    from: EMAIL_FROM,
    to: email,
    subject: 'Reset your Bubbdub password',
    react: PasswordResetEmail({ resetUrl }),
  });

  if (error) {
    console.error('Failed to send password reset email:', error);
    throw new Error('Failed to send password reset email');
  }
}

// Re-export for convenience
export { VerificationEmail, PasswordResetEmail };
