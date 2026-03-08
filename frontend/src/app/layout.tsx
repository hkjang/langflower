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
  FolderKanban,
  LogOut,
  Menu,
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
  roles: UserRole[]
}

interface NavGroup {
  id: string
  label: string
  icon: any
  items: NavItem[]
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: BarChart3,
    items: [{ href: '/', label: 'Dashboard', roles: ['owner', 'admin', 'editor', 'viewer', 'support', 'auditor'] }],
  },
  {
    id: 'workspace',
    label: 'Workspace',
    icon: FolderKanban,
    items: [
      { href: '/projects', label: 'Projects', roles: ['owner', 'admin', 'editor', 'viewer'] },
      { href: '/flows', label: 'Flows', roles: ['owner', 'admin', 'editor', 'viewer'] },
      { href: '/deployments', label: 'Deployments', roles: ['owner', 'admin', 'editor', 'viewer'] },
      { href: '/tests', label: 'Tests', roles: ['owner', 'admin', 'editor'] },
      { href: '/embed-lab', label: 'Embed Lab', roles: ['owner', 'admin', 'editor', 'viewer'] },
    ],
  },
  {
    id: 'operations',
    label: 'Operations',
    icon: CheckSquare,
    items: [
      { href: '/approvals', label: 'Approvals', roles: ['owner', 'admin', 'editor'] },
      { href: '/sessions', label: 'Sessions', roles: ['owner', 'admin', 'editor', 'viewer'] },
      { href: '/cost', label: 'Cost', roles: ['owner', 'admin', 'viewer'] },
      { href: '/api-keys', label: 'API Keys', roles: ['owner', 'admin', 'editor'] },
      { href: '/audit-logs', label: 'Audit Logs', roles: ['owner', 'admin', 'auditor'] },
    ],
  },
  {
    id: 'langflow',
    label: 'Langflow',
    icon: Database,
    items: [
      { href: '/langflow-control', label: 'Control Center', roles: ['owner', 'admin', 'editor', 'viewer'] },
      { href: '/langflow-mcp', label: 'MCP Manager', roles: ['owner', 'admin', 'editor', 'viewer'] },
      { href: '/langflow-mcp-bulk', label: 'MCP Bulk Ops', roles: ['owner', 'admin', 'editor', 'viewer'] },
      { href: '/langflow-mcp-runbooks', label: 'MCP Runbooks', roles: ['owner', 'admin', 'editor', 'viewer'] },
      { href: '/langflow-mcp-lab', label: 'MCP Lab', roles: ['owner', 'admin', 'editor', 'viewer'] },
      { href: '/langflow-mcp-insights', label: 'MCP Insights', roles: ['owner', 'admin', 'editor', 'viewer'] },
      { href: '/langflow-erd', label: 'ERD', roles: ['owner', 'admin', 'editor', 'viewer'] },
      { href: '/langflow-activity', label: 'Activity', roles: ['owner', 'admin', 'editor', 'viewer'] },
      { href: '/langflow-api-docs', label: 'API Docs', roles: ['owner', 'admin', 'editor', 'viewer'] },
    ],
  },
  {
    id: 'admin',
    label: 'Admin',
    icon: Users,
    items: [{ href: '/admin/users', label: 'Users', roles: ['owner', 'admin'] }],
  },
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
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    void checkAuth()
  }, [])

  useEffect(() => {
    setMounted(true)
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
  const canHighlightActivePath = mounted && Boolean(pathname)
  const navGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.roles.includes(userRole)),
  })).filter((group) => group.items.length > 0)
  const activeGroup = navGroups.find((group) => canHighlightActivePath && group.items.some((item) => pathname === item.href || pathname?.startsWith(item.href + '/'))) ?? navGroups[0]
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
                  {navGroups.map((group) => {
                    const firstItem = group.items[0]
                    if (!firstItem) return null
                    const isGroupActive = activeGroup?.id === group.id
                    const GroupIcon = group.icon
                    return (
                      <Link
                        key={group.id}
                        href={firstItem.href}
                        className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                          isGroupActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                        }`}
                      >
                        <GroupIcon className="h-4 w-4" />
                        {group.label}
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
                  {navGroups.map((group) => {
                    const GroupIcon = group.icon
                    return (
                      <div key={group.id} className="space-y-1">
                        <div className="flex items-center gap-2 px-2 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          <GroupIcon className="h-4 w-4" />
                          {group.label}
                        </div>
                        {group.items.map((item) => {
                          const isActive = canHighlightActivePath && (pathname === item.href || pathname?.startsWith(item.href + '/'))
                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              onClick={() => setMobileMenuOpen(false)}
                              className={`ml-3 flex items-center rounded-lg px-4 py-3 text-sm font-medium transition-colors ${
                                isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                              }`}
                            >
                              {item.label}
                            </Link>
                          )
                        })}
                      </div>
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

          <div className="mx-auto w-full px-4 py-6 md:px-6 md:py-8">
            <div className="md:flex md:gap-6">
              <aside className="hidden md:block md:w-64 md:shrink-0">
                <div className="sticky top-24 space-y-2 rounded-lg border bg-white p-3">
                  <div className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{activeGroup?.label || 'Menu'}</div>
                  {activeGroup?.items.map((item) => {
                    const isActive = canHighlightActivePath && (pathname === item.href || pathname?.startsWith(item.href + '/'))
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`flex items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                          isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                        }`}
                      >
                        {item.label}
                      </Link>
                    )
                  })}
                </div>
              </aside>
              <main className="min-w-0 flex-1">{children}</main>
            </div>
          </div>
        </div>
      </body>
    </html>
  )
}
