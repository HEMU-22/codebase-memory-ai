import React, { useMemo } from 'react';
import { PasswordStrength } from '../../types/auth';
import { Check, X } from 'lucide-react';

interface PasswordMeterProps {
  password: string;
}

export const PasswordMeter: React.FC<PasswordMeterProps> = ({ password }) => {
  const strength: PasswordStrength = useMemo(() => {
    let score = 0;
    const hasMinLength = password.length >= 8;
    const hasNumber = /\d/.test(password);
    const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(password);
    const hasUppercase = /[A-Z]/.test(password);

    if (hasMinLength) score += 1;
    if (hasNumber) score += 1;
    if (hasSpecialChar) score += 1;
    if (hasUppercase) score += 1;

    let label: PasswordStrength['label'] = 'Weak';
    let color = 'bg-rose-500';

    if (score === 2) {
      label = 'Fair';
      color = 'bg-amber-500';
    } else if (score === 3) {
      label = 'Good';
      color = 'bg-cyan-500';
    } else if (score === 4) {
      label = 'Strong';
      color = 'bg-emerald-500';
    }

    return {
      score,
      label,
      color,
      hasMinLength,
      hasNumber,
      hasSpecialChar,
      hasUppercase,
    };
  }, [password]);

  if (!password) return null;

  return (
    <div className="space-y-2 mt-1">
      {/* 4-segment strength bar */}
      <div className="flex items-center space-x-1.5">
        {[1, 2, 3, 4].map((seg) => (
          <div
            key={seg}
            className={`h-1 flex-1 rounded-full transition-all duration-300 ${
              seg <= strength.score ? strength.color : 'bg-slate-800'
            }`}
          />
        ))}
        <span className="text-[11px] font-medium text-slate-300 ml-1.5 min-w-[42px] text-right">
          {strength.label}
        </span>
      </div>

      {/* Real-time checklist rules */}
      <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-400 pt-1">
        <div className={`flex items-center space-x-1 ${strength.hasMinLength ? 'text-emerald-400' : ''}`}>
          {strength.hasMinLength ? <Check className="w-3 h-3 text-emerald-400" /> : <X className="w-3 h-3 text-slate-600" />}
          <span>8+ characters</span>
        </div>
        <div className={`flex items-center space-x-1 ${strength.hasUppercase ? 'text-emerald-400' : ''}`}>
          {strength.hasUppercase ? <Check className="w-3 h-3 text-emerald-400" /> : <X className="w-3 h-3 text-slate-600" />}
          <span>Uppercase letter</span>
        </div>
        <div className={`flex items-center space-x-1 ${strength.hasNumber ? 'text-emerald-400' : ''}`}>
          {strength.hasNumber ? <Check className="w-3 h-3 text-emerald-400" /> : <X className="w-3 h-3 text-slate-600" />}
          <span>Number (0-9)</span>
        </div>
        <div className={`flex items-center space-x-1 ${strength.hasSpecialChar ? 'text-emerald-400' : ''}`}>
          {strength.hasSpecialChar ? <Check className="w-3 h-3 text-emerald-400" /> : <X className="w-3 h-3 text-slate-600" />}
          <span>Symbol (!@#$)</span>
        </div>
      </div>
    </div>
  );
};
