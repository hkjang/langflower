'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter, usePathname } from 'next/navigation'
import { Noto_Sans_KR } from 'next/font/google'
import './globals.css'
import {
  FolderKanban,
  GitBranch,
  Rocket,
  Key,
  Settings,
  BarChart3,
  FlaskConical,
  CheckSquare,
  History,
  LogOut,
  User,
  Menu,
  X,
  ChevronDown,
  FileText,
  Users,
} from 'lucide-react'
import { authApi } from '@/lib/api'

const notoSansKR = Noto_Sans_KR({ subsets: ['latin'], weight: ['400', '500', '700'], display: 'swap' })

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
    checkAuth()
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
    } catch (error) {
      localStorage.removeItem('access_token')
    } finally {
      setLoading(false)
    }
  }

  const handleLogout = () => {
    localStorage.removeItem('access_token')
    router.push('/login')
  }

  const allNavItems = [
    { href: '/', label: '대시보드', icon: BarChart3, roles: ['owner', 'admin', 'editor', 'viewer', 'support', 'auditor'] },
    { href: '/projects', label: '프로젝트', icon: FolderKanban, roles: ['owner', 'admin', 'editor', 'viewer'] },
    { href: '/flows', label: '플로우', icon: GitBranch, roles: ['owner', 'admin', 'editor', 'viewer'] },
    { href: '/deployments', label: '배포', icon: Rocket, roles: ['owner', 'admin', 'editor', 'viewer'] },
    { href: '/tests', label: '테스트', icon: FlaskConical, roles: ['owner', 'admin', 'editor'] },
    { href: '/embed-lab', label: 'Embed Lab', icon: FlaskConical, roles: ['owner', 'admin', 'editor', 'viewer'] },
    { href: '/cost', label: '분석', icon: BarChart3, roles: ['owner', 'admin', 'viewer'] },
    { href: '/approvals', label: '승인', icon: CheckSquare, roles: ['owner', 'admin', 'editor'] },
    { href: '/sessions', label: '세션', icon: History, roles: ['owner', 'admin', 'editor', 'viewer'] },
    { href: '/api-keys', label: 'API 키', icon: Key, roles: ['owner', 'admin', 'editor'] },
    { href: '/audit-logs', label: '감사 로그', icon: FileText, roles: ['owner', 'admin', 'auditor'] },
    { href: '/admin/users', label: '사용자', icon: Users, roles: ['owner', 'admin'] },
    { href: '/settings', label: '설정', icon: Settings, roles: ['owner', 'admin', 'editor', 'viewer', 'support', 'auditor'] },
  ]

  const userRole = user?.role || 'viewer'
  const navItems = allNavItems.filter(item => item.roles.includes(userRole))

  // Pages that don't require auth
  const publicPages = ['/login', '/register']
  const isPublicPage = publicPages.includes(pathname ?? '')

  if (loading) {
    return (
      <html lang="ko">
        <body className={notoSansKR.className}>
          <div className="min-h-screen flex items-center justify-center">
            <div className="animate-pulse">로딩 중...</div>
          </div>
        </body>
      </html>
    )
  }

  // Show simple layout for public pages
  if (isPublicPage) {
    return (
      <html lang="ko">
        <body className={notoSansKR.className}>
          <div className="min-h-screen bg-background">
            <header className="border-b">
              <div className="container mx-auto px-4 py-4 flex items-center justify-between">
                <Link href="/" className="text-xl font-bold">Langflow 관리</Link>
              </div>
            </header>
            <main className="container mx-auto px-4 py-8">
              {children}
            </main>
          </div>
        </body>
      </html>
    )
  }

  // Redirect to login if not authenticated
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
          <header className="border-b bg-white sticky top-0 z-50">
            <div className="container mx-auto px-4">
              <div className="flex items-center justify-between h-16">
                {/* Logo */}
                <Link href="/" className="text-xl font-bold text-primary">
                  Langflow
                </Link>

                {/* Desktop Navigation */}
                <nav className="hidden md:flex items-center gap-1">
                  {navItems.map((item) => {
                    const isActive = pathname === item.href || pathname?.startsWith(item.href + '/')
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-primary text-primary-foreground'
                            : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                        }`}
                      >
                        <item.icon className="h-4 w-4" />
                        {item.label}
                      </Link>
                    )
                  })}
                </nav>

                {/* User Menu */}
                <div className="hidden md:flex items-center gap-3">
                  <div className="relative">
                    <button
                      onClick={() => setUserMenuOpen(!userMenuOpen)}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-muted transition-colors"
                    >
                      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                        <User className="h-4 w-4 text-primary" />
                      </div>
                      <span className="text-sm font-medium">
                        {user?.email || '사용자'}
                      </span>
                      <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    </button>

                    {userMenuOpen && (
                      <>
                        <div
                          className="fixed inset-0"
                          onClick={() => setUserMenuOpen(false)}
                        />
                        <div className="absolute right-0 mt-2 w-56 bg-white border rounded-lg shadow-lg py-1">
                          <div className="px-4 py-3 border-b">
                            <p className="text-sm font-medium">{user?.email}</p>
                            <p className="text-xs text-muted-foreground">{user?.role || '사용자'}</p>
                          </div>
                          <Link
                            href="/settings"
                            className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-muted"
                            onClick={() => setUserMenuOpen(false)}
                          >
                            <Settings className="h-4 w-4" />
                            설정
                          </Link>
                          <button
                            onClick={handleLogout}
                            className="flex items-center gap-2 px-4 py-2 text-sm text-destructive hover:bg-muted w-full"
                          >
                            <LogOut className="h-4 w-4" />
                            로그아웃
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Mobile Menu Button */}
                <button
                  onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                  className="md:hidden p-2"
                >
                  {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
                </button>
              </div>
            </div>

            {/* Mobile Navigation */}
            {mobileMenuOpen && (
              <div className="md:hidden border-t">
                <nav className="container mx-auto px-4 py-4 space-y-1">
                  {navItems.map((item) => {
                    const isActive = pathname === item.href || pathname?.startsWith(item.href + '/')
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-primary text-primary-foreground'
                            : 'text-muted-foreground hover:text-foreground hover:bg-muted'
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
                    className="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-destructive hover:bg-muted w-full"
                  >
                    <LogOut className="h-5 w-5" />
                    로그아웃
                  </button>
                </nav>
              </div>
            )}
          </header>
          <main className="container mx-auto max-w-7xl px-4 py-6 md:py-8">
            {children}
          </main>
        </div>
      </body>
    </html>
  )
}
