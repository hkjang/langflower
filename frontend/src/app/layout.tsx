'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Noto_Sans_KR } from 'next/font/google'
import './globals.css'
import {
  BarChart3,
  CheckSquare,
  ChevronDown,
  Database,
  FileText,
  FlaskConical,
  FolderKanban,
  GitBranch,
  History,
  Key,
  LogOut,
  Menu,
  Rocket,
  Settings,
  User,
  Users,
  X,
} from 'lucide-react'
import { authApi } from '@/lib/api'

const notoSansKR = Noto_Sans_KR({ subsets: ['latin'], weight: ['400', '500', '700'], display: 'swap' })

type UserRole = 'owner' | 'admin' | 'editor' | 'viewer' | 'support' | 'auditor'

interface NavItem {
  href: string
  label: string
  icon: any
  roles: UserRole[]
}

const ALL_NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Dashboard', icon: BarChart3, roles: ['owner', 'admin', 'editor', 'viewer', 'support', 'auditor'] },
  { href: '/projects', label: 'Projects', icon: FolderKanban, roles: ['owner', 'admin', 'editor', 'viewer'] },
  { href: '/flows', label: 'Flows', icon: GitBranch, roles: ['owner', 'admin', 'editor', 'viewer'] },
  { href: '/deployments', label: 'Deployments', icon: Rocket, roles: ['owner', 'admin', 'editor', 'viewer'] },
  { href: '/tests', label: 'Tests', icon: FlaskConical, roles: ['owner', 'admin', 'editor'] },
  { href: '/embed-lab', label: 'Embed Lab', icon: FlaskConical, roles: ['owner', 'admin', 'editor', 'viewer'] },
  { href: '/cost', label: 'Cost', icon: BarChart3, roles: ['owner', 'admin', 'viewer'] },
  { href: '/approvals', label: 'Approvals', icon: CheckSquare, roles: ['owner', 'admin', 'editor'] },
  { href: '/sessions', label: 'Sessions', icon: History, roles: ['owner', 'admin', 'editor', 'viewer'] },
  { href: '/api-keys', label: 'API Keys', icon: Key, roles: ['owner', 'admin', 'editor'] },
  { href: '/audit-logs', label: 'Audit Logs', icon: FileText, roles: ['owner', 'admin', 'auditor'] },
  { href: '/admin/users', label: 'Users', icon: Users, roles: ['owner', 'admin'] },
  { href: '/langflow-erd', label: 'Langflow ERD', icon: Database, roles: ['owner', 'admin', 'editor', 'viewer'] },
  { href: '/settings', label: 'Settings', icon: Settings, roles: ['owner', 'admin', 'editor', 'viewer', 'support', 'auditor'] },
]

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const router = useRouter()
  const pathname = usePathname()
  const [user, setUser] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)

  useEffect(() => {
    void checkAuth()
  }, [])

  useEffect(() => {
    setMobileMenuOpen(false)
    setUserMenuOpen(false)
  }, [pathname])

  const checkAuth = async () => {
    const token = localStorage.getItem('access_token')
    if (!token) {
      setLoading(false)
      return
    }

    try {
      const response = await authApi.me()
      setUser(response.data)
    } catch {
      localStorage.removeItem('access_token')
    } finally {
      setLoading(false)
    }
  }

  const handleLogout = () => {
    localStorage.removeItem('access_token')
    router.push('/login')
  }

  const userRole: UserRole = user?.role || 'viewer'
  const navItems = ALL_NAV_ITEMS.filter((item) => item.roles.includes(userRole))
  const isPublicPage = pathname === '/login' || pathname === '/register'

  if (loading) {
    return (
      <html lang="ko">
        <body className={notoSansKR.className}>
          <div className="flex min-h-screen items-center justify-center">
            <div className="animate-pulse">Loading...</div>
          </div>
        </body>
      </html>
    )
  }

  if (isPublicPage) {
    return (
      <html lang="ko">
        <body className={notoSansKR.className}>
          <div className="min-h-screen bg-background">
            <header className="border-b">
              <div className="container mx-auto flex items-center justify-between px-4 py-4">
                <Link href="/" className="text-xl font-bold">
                  Langflow Admin
                </Link>
              </div>
            </header>
            <main className="container mx-auto px-4 py-8">{children}</main>
          </div>
        </body>
      </html>
    )
  }

  if (!user && !isPublicPage) {
    if (typeof window !== 'undefined') {
      router.push('/login')
    }
    return null
  }

  return (
    <html lang="ko">
      <body className={notoSansKR.className}>
        <div className="min-h-screen bg-background">
          <header className="sticky top-0 z-50 border-b bg-white">
            <div className="container mx-auto px-4">
              <div className="flex h-16 items-center justify-between">
                <Link href="/" className="text-xl font-bold text-primary">
                  Langflow
                </Link>

                <nav className="hidden items-center gap-1 md:flex">
                  {navItems.map((item) => {
                    const isActive = pathname === item.href || pathname?.startsWith(item.href + '/')
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                          isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                        }`}
                      >
                        <item.icon className="h-4 w-4" />
                        {item.label}
                      </Link>
                    )
                  })}
                </nav>

                <div className="hidden items-center gap-3 md:flex">
                  <div className="relative">
                    <button
                      onClick={() => setUserMenuOpen(!userMenuOpen)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 transition-colors hover:bg-muted"
                    >
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10">
                        <User className="h-4 w-4 text-primary" />
                      </div>
                      <span className="text-sm font-medium">{user?.email || 'User'}</span>
                      <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    </button>

                    {userMenuOpen && (
                      <>
                        <div className="fixed inset-0" onClick={() => setUserMenuOpen(false)} />
                        <div className="absolute right-0 mt-2 w-56 rounded-lg border bg-white py-1 shadow-lg">
                          <div className="border-b px-4 py-3">
                            <p className="text-sm font-medium">{user?.email}</p>
                            <p className="text-xs text-muted-foreground">{user?.role || 'User'}</p>
                          </div>
                          <Link
                            href="/settings"
                            className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-muted"
                            onClick={() => setUserMenuOpen(false)}
                          >
                            <Settings className="h-4 w-4" />
                            Settings
                          </Link>
                          <button
                            onClick={handleLogout}
                            className="flex w-full items-center gap-2 px-4 py-2 text-sm text-destructive hover:bg-muted"
                          >
                            <LogOut className="h-4 w-4" />
                            Logout
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="p-2 md:hidden">
                  {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
                </button>
              </div>
            </div>

            {mobileMenuOpen && (
              <div className="border-t md:hidden">
                <nav className="container mx-auto space-y-1 px-4 py-4">
                  {navItems.map((item) => {
                    const isActive = pathname === item.href || pathname?.startsWith(item.href + '/')
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium transition-colors ${
                          isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                        }`}
                      >
                        <item.icon className="h-5 w-5" />
                        {item.label}
                      </Link>
                    )
                  })}
                  <hr className="my-2" />
                  <button
                    onClick={handleLogout}
                    className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium text-destructive hover:bg-muted"
                  >
                    <LogOut className="h-5 w-5" />
                    Logout
                  </button>
                </nav>
              </div>
            )}
          </header>

          <main className="container mx-auto max-w-7xl px-4 py-6 md:py-8">{children}</main>
        </div>
      </body>
    </html>
  )
}
