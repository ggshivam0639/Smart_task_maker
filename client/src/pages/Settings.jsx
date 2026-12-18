import { zodResolver } from '@hookform/resolvers/zod';
import { Check } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../lib/api.js';
import { AVATARS, findAvatar } from '../lib/avatar.js';
import { cn } from '../lib/utils.js';
import { changePasswordSchema, profileSchema } from '../lib/schemas.js';
import { PageHeader } from '../components/common/PageHeader.jsx';
import { Field } from '../components/common/Field.jsx';
import Avatar from '../components/common/Avatar.jsx';
import { Button } from '../components/ui/button.jsx';
import { Card, CardDescription, CardHeader, CardTitle } from '../components/ui/card.jsx';

function AvatarPicker() {
  const { user, setUser } = useAuth();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(user.avatar ?? null);
  const [error, setError] = useState('');

  const save = useMutation({
    mutationFn: (avatar) => api.patch('/auth/profile', { avatar }),
    onSuccess: ({ user: updated }) => {
      setUser(updated);
      setSelected(updated.avatar ?? null);
      setOpen(false);
      setError('');
    },
    onError: (err) => setError(err.message),
  });

  const current = findAvatar(user.avatar);
  const preview = findAvatar(selected);

  const openGallery = () => {
    setSelected(user.avatar ?? null);
    setError('');
    setOpen(true);
  };

  return (
    <div className="rounded-xl border border-border/70 bg-muted/20 p-3" role="group" aria-label="Profile avatar">
      {!open ? (
        <div className="flex items-center gap-3">
          <Avatar avatar={user.avatar} name={user.name} className="size-12 text-base" />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium">
              {current ? `${current.label} — ${current.style}` : 'Default avatar (initials)'}
            </p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
              Choose a built-in avatar from the gallery. No link or upload needed.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={openGallery}>
            Change Avatar
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center gap-3" role="group" aria-label="Avatar preview">
            <Avatar avatar={selected} name={user.name} className="size-14 text-lg" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium">
                {preview ? `${preview.label} — ${preview.style}` : 'Default avatar (initials)'}
              </p>
              <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
                Preview updates as you select. Save to apply it to your account.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5" role="group" aria-label="Avatar gallery">
            <button
              type="button"
              aria-pressed={selected === null}
              aria-label="Default avatar"
              onClick={() => setSelected(null)}
              className={cn(
                'flex flex-col items-center gap-1 rounded-lg border p-1.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                selected === null
                  ? 'border-primary bg-primary/10 ring-1 ring-primary'
                  : 'border-border/70 bg-background/70 hover:bg-muted/60',
              )}
            >
              <span className="relative">
                <Avatar avatar={null} name={user.name} className="size-11 text-sm" />
                {selected === null && (
                  <span className="absolute -bottom-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                  </span>
                )}
              </span>
              <span className="text-[11px] font-medium leading-none">Default</span>
            </button>

            {AVATARS.map((avatar) => {
              const active = selected === avatar.id;
              return (
                <button
                  key={avatar.id}
                  type="button"
                  aria-pressed={active}
                  aria-label={avatar.label}
                  onClick={() => setSelected(avatar.id)}
                  className={cn(
                    'flex flex-col items-center gap-1 rounded-lg border p-1.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'border-primary bg-primary/10 ring-1 ring-primary'
                      : 'border-border/70 bg-background/70 hover:bg-muted/60',
                  )}
                >
                  <span className="relative">
                    <Avatar avatar={avatar.id} name={avatar.label} className="size-11 text-sm" />
                    {active && (
                      <span className="absolute -bottom-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                      </span>
                    )}
                  </span>
                  <span className="text-[11px] font-medium leading-none">{avatar.label}</span>
                </button>
              );
            })}
          </div>

          {error && (
            <p role="alert" className="text-[12px] leading-relaxed text-destructive">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              disabled={save.isPending}
              onClick={() => save.mutate(selected)}
            >
              {save.isPending ? 'Saving...' : 'Save avatar'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={save.isPending}
              onClick={() => save.mutate(null)}
            >
              Reset to default
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={save.isPending}
              onClick={() => {
                setOpen(false);
                setError('');
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
      {!open && save.isSuccess && (
        <p role="status" className="mt-2 inline-flex items-center gap-1.5 text-[12px] text-muted-foreground">
          <Check className="size-3.5 text-primary" strokeWidth={2.4} aria-hidden="true" />
          Avatar saved
        </p>
      )}
    </div>
  );
}

function ProfileForm() {
  const { user, setUser } = useAuth();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user.name,
      timezone: user.timezone ?? 'UTC',
    },
  });

  const update = useMutation({
    mutationFn: (values) => api.patch('/auth/profile', values),
    onSuccess: ({ user: updated }) => setUser(updated),
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const { user: updated } = await update.mutateAsync(values);
      reset({ name: updated.name, timezone: updated.timezone });
    } catch (err) {
      setError('root', { message: err.message });
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Profile</CardTitle>
        <CardDescription>How your name and profile picture appear across the workspace.</CardDescription>
      </CardHeader>

      <AvatarPicker />

      <form onSubmit={onSubmit} className="mt-4 space-y-4" noValidate>
        <Field
          id="name"
          label="Name"
          error={errors.name?.message}
          {...register('name')}
        />
        <Field
          id="email"
          label="Email"
          value={user.email}
          readOnly
          disabled
          hint="Email changes are not supported yet."
        />
        <Field
          id="timezone"
          label="Timezone"
          error={errors.timezone?.message}
          hint="IANA name, for example Asia/Kolkata"
          {...register('timezone')}
        />

        {errors.root && <p role="alert" className="text-sm text-destructive">{errors.root.message}</p>}

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={update.isPending}>
            {update.isPending ? 'Saving...' : 'Save changes'}
          </Button>
          {update.isSuccess && (
            <span role="status" className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground">
              <Check className="size-3.5 text-primary" strokeWidth={2.4} aria-hidden="true" />
              Saved
            </span>
          )}
        </div>
      </form>
    </Card>
  );
}

function PasswordForm() {
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const changePassword = useMutation({
    mutationFn: ({ currentPassword, newPassword }) =>
      api.patch('/auth/password', { currentPassword, newPassword }),
    onSuccess: () => reset(),
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await changePassword.mutateAsync(values);
    } catch (err) {
      setError('root', { message: err.message });
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Password</CardTitle>
        <CardDescription>Changing your password keeps you signed in here.</CardDescription>
      </CardHeader>

      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field
          id="currentPassword"
          label="Current password"
          type="password"
          autoComplete="current-password"
          error={errors.currentPassword?.message}
          {...register('currentPassword')}
        />
        <Field
          id="newPassword"
          label="New password"
          type="password"
          autoComplete="new-password"
          error={errors.newPassword?.message}
          {...register('newPassword')}
        />
        <Field
          id="confirmPassword"
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />

        {errors.root && <p role="alert" className="text-sm text-destructive">{errors.root.message}</p>}

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={changePassword.isPending}>
            {changePassword.isPending ? 'Updating...' : 'Update password'}
          </Button>
          {changePassword.isSuccess && (
            <span role="status" className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground">
              <Check className="size-3.5 text-primary" strokeWidth={2.4} aria-hidden="true" />
              Password updated
            </span>
          )}
        </div>
      </form>
    </Card>
  );
}

export default function Settings() {
  return (
    <>
      <PageHeader title="Settings" description="Manage your profile and account security." />
      <div className="grid gap-4 lg:grid-cols-2">
        <ProfileForm />
        <PasswordForm />
      </div>
    </>
  );
}
