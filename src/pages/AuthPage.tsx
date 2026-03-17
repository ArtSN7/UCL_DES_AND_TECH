import { useState } from 'react';
import logo from '@/assets/logo.png';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/authContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getSetup } from '@/lib/budgetStore';

const AuthPage = () => {
  const navigate = useNavigate();
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password.trim()) {
      setError('Email and password are required');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    if (mode === 'signup' && !name.trim()) {
      setError('Name is required');
      return;
    }

    setLoading(true);
    const result = mode === 'signin'
      ? await signIn(email, password)
      : await signUp(email, password, name);
    setLoading(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    const setup = getSetup();
    navigate(setup ? '/dashboard' : '/setup');
  };

  return (
    <div className="flex flex-col min-h-screen bg-background max-w-md mx-auto">
      <div className="flex-1 flex flex-col justify-center px-6 py-12">
        <div className="mb-10 flex flex-col items-center text-center">
          <img src={logo} alt="FunFund" className="w-16 h-16 mb-4" />
          <h1 className="text-2xl font-bold text-foreground tracking-tight">FunFund</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {mode === 'signin' ? 'Welcome back' : 'Create your account'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {mode === 'signup' && (
            <div>
              <label className="text-xs text-muted-foreground mb-1.5 block">Name</label>
              <Input
                value={name}
                onChange={e => setName(e.target.value)}
                className="bg-muted/50 border-border/50"
                placeholder="Your name"
                maxLength={100}
              />
            </div>
          )}

          <div>
            <label className="text-xs text-muted-foreground mb-1.5 block">Email</label>
            <Input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="bg-muted/50 border-border/50"
              placeholder="you@example.com"
              maxLength={255}
            />
          </div>

          <div>
            <label className="text-xs text-muted-foreground mb-1.5 block">Password</label>
            <Input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="bg-muted/50 border-border/50"
              placeholder="••••••••"
              maxLength={128}
            />
          </div>

          {error && (
            <p className="text-xs text-destructive">{error}</p>
          )}

          <Button
            type="submit"
            disabled={loading}
            className="w-full h-12 bg-primary text-primary-foreground hover:bg-primary/90 font-medium mt-2"
          >
            {loading ? '...' : mode === 'signin' ? 'Sign In' : 'Create Account'}
          </Button>
        </form>

        <button
          onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(''); }}
          className="text-sm text-muted-foreground mt-6 text-center hover:text-foreground transition-colors"
        >
          {mode === 'signin' ? "Don't have an account? Sign up" : 'Already have an account? Sign in'}
        </button>
      </div>
    </div>
  );
};

export default AuthPage;
