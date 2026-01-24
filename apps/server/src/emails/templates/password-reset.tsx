import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from '@react-email/components';

interface PasswordResetEmailProps {
  resetUrl: string;
}

export function PasswordResetEmail({ resetUrl }: PasswordResetEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>Reset your Bubbdub password</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={heading}>Password Reset</Heading>
          <Text style={paragraph}>
            Forgot your password? No worries, it happens to the best of us!
          </Text>
          <Text style={paragraph}>
            Click the button below to choose a new password:
          </Text>
          <Section style={buttonContainer}>
            <Button href={resetUrl} style={button}>
              Reset Password
            </Button>
          </Section>
          <Text style={paragraph}>
            Or copy and paste this link into your browser:
          </Text>
          <Link href={resetUrl} style={link}>
            {resetUrl}
          </Link>
          <Text style={warning}>
            This link will expire in 1 hour for security reasons.
          </Text>
          <Text style={footer}>
            If you didn't request a password reset, you can safely ignore this email.
            Your password won't be changed.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

// Same styles as verification, plus warning
const main = {
  backgroundColor: '#f6f9fc',
  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
};

const container = {
  backgroundColor: '#ffffff',
  margin: '0 auto',
  padding: '40px 20px',
  maxWidth: '560px',
  borderRadius: '8px',
};

const heading = {
  color: '#1f2937',
  fontSize: '28px',
  fontWeight: '700',
  textAlign: 'center' as const,
  margin: '0 0 24px',
};

const paragraph = {
  color: '#4b5563',
  fontSize: '16px',
  lineHeight: '26px',
  margin: '0 0 16px',
};

const buttonContainer = {
  textAlign: 'center' as const,
  margin: '32px 0',
};

const button = {
  backgroundColor: '#6366f1',
  borderRadius: '8px',
  color: '#ffffff',
  fontSize: '16px',
  fontWeight: '600',
  textDecoration: 'none',
  textAlign: 'center' as const,
  padding: '14px 28px',
  display: 'inline-block',
};

const link = {
  color: '#6366f1',
  fontSize: '14px',
  wordBreak: 'break-all' as const,
};

const warning = {
  color: '#f59e0b',
  fontSize: '14px',
  marginTop: '24px',
};

const footer = {
  color: '#9ca3af',
  fontSize: '14px',
  marginTop: '32px',
};

export default PasswordResetEmail;
