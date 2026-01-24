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

interface VerificationEmailProps {
  verificationUrl: string;
}

export function VerificationEmail({ verificationUrl }: VerificationEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>Verify your Bubbdub account - Time to hear your manga!</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={heading}>Welcome to Bubbdub!</Heading>
          <Text style={paragraph}>
            You're in! Time to hear your manga come to life.
          </Text>
          <Text style={paragraph}>
            Click the button below to verify your email and start dubbing:
          </Text>
          <Section style={buttonContainer}>
            <Button href={verificationUrl} style={button}>
              Verify My Email
            </Button>
          </Section>
          <Text style={paragraph}>
            Or copy and paste this link into your browser:
          </Text>
          <Link href={verificationUrl} style={link}>
            {verificationUrl}
          </Link>
          <Text style={footer}>
            If you didn't create a Bubbdub account, you can safely ignore this email.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

// Styles - Bubbdub brand colors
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
  backgroundColor: '#6366f1', // Indigo - Bubbdub brand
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

const footer = {
  color: '#9ca3af',
  fontSize: '14px',
  marginTop: '32px',
};

export default VerificationEmail;
