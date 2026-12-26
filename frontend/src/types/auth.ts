export type LightingMood = 'amber' | 'cyan' | 'sunset';

export interface MoodConfig {
  id: LightingMood;
  name: string;
  temperature: string;
  beamGradient: string;
  radialGlow: string;
  bulbColor: string;
  accentColor: string;
  accentBorder: string;
  dustColor: string;
  description: string;
}

export type AuthMode = 'login' | 'signup' | 'forgot-password';

export interface LoginFormData {
  email: string;
  password: string;
  rememberMe: boolean;
}

export interface SignupFormData {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  agreeTerms: boolean;
}

export interface PasswordStrength {
  score: number; // 0 - 4
  label: 'Weak' | 'Fair' | 'Good' | 'Strong';
  color: string;
  hasMinLength: boolean;
  hasNumber: boolean;
  hasSpecialChar: boolean;
  hasUppercase: boolean;
}
