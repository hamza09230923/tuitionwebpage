import { useState, useEffect, useRef } from 'react'
import { Link, useSearchParams, useNavigate } from 'react-router-dom'
import { trackLeadConsultation } from '../utils/metaPixel'
import SiteFooter from '../components/SiteFooter'
import BrandMark from '../components/BrandMark'
import {
  Menu,
  X,
  ArrowRight,
  MessageCircle,
  Check,
  ArrowLeft,
} from 'lucide-react'
import testimonialVideo1 from '../testimonials/testimonial1-5gwMtUAO.mp4'
import testimonialVideo2 from '../testimonials/testimonial2.mp4'
import testimonialVideo3 from '../testimonials/testmonial3.mp4'
import testimonialVideo4 from '../testimonials/testimonial4.mp4'
import testimonialVideo5 from '../testimonials/testimonial5.mp4'
import parentTestimonialVideo from '../testimonials/parentTestimonial.MP4'
import studentTestimonialVideo from '../testimonials/studentTestimonial.MP4'

function trackLeadWhatsApp() {
  if (window.gtag) {
    window.gtag('event', 'conversion', {
      send_to: 'AW-11111111111/lead_whatsapp_QQQ',
    })
  }
  if (window.fbq) {
    window.fbq('track', 'Lead', { content_name: 'WhatsApp Contact' })
  }
}

function TestimonialVideo({ src, className = '' }) {
  const videoRef = useRef(null)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const handleLoadedMetadata = () => {
      if (video.readyState >= 2) {
        video.currentTime = 0.01
        video.pause()
      }
    }

    video.addEventListener('loadedmetadata', handleLoadedMetadata)

    if (video.readyState < 2) {
      video.load()
    } else {
      handleLoadedMetadata()
    }

    return () => {
      video.removeEventListener('loadedmetadata', handleLoadedMetadata)
    }
  }, [src])

  return (
    <video
      ref={videoRef}
      className={className}
      controls
      playsInline
      preload="metadata"
    >
      <source src={src} type="video/mp4" />
      Your browser does not support the video tag.
    </video>
  )
}

const testimonialVideos = [
  { src: parentTestimonialVideo, id: 7, name: 'Parent Testimonial', subjects: ['Parent Feedback'], improvementLabel: 'Family experience' },
  { src: studentTestimonialVideo, id: 6, name: 'Student Testimonial', subjects: ['Student Feedback'], improvementLabel: 'Learning experience' },
  { src: testimonialVideo5, id: 5, name: 'Labib', subjects: ['English Literature'], improvedBy: 3 },
  { src: testimonialVideo4, id: 4, name: 'Mia', subjects: ['English Literature'], improvedBy: 3 },
  { src: testimonialVideo3, id: 3, name: 'Eyaad', subjects: ['Physics'], improvedBy: 2 },
  { src: testimonialVideo2, id: 2, name: 'Atiya', subjects: ['Maths', 'English Literature'], improvedBy: 2 },
  { src: testimonialVideo1, id: 1, name: 'Nihal', subjects: ['Maths', 'English Literature'], improvedBy: 1 }
]

function Package({ coursePage = false }) {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const year = searchParams.get('year') || '9'
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [pricingMode, setPricingMode] = useState(coursePage ? 'bundle' : 'best')
  const [activeTestimonialIndex, setActiveTestimonialIndex] = useState(5)
  const [carouselTransitionEnabled, setCarouselTransitionEnabled] = useState(true)
  const [visibleTestimonialCount, setVisibleTestimonialCount] = useState(() => {
    if (typeof window !== 'undefined') {
      if (window.innerWidth >= 1024) return 3
      if (window.innerWidth >= 768) return 2
      return 1
    }
    return 1
  })
  const totalTestimonialVideos = testimonialVideos.length
  const loopedTestimonialVideos = [...testimonialVideos, ...testimonialVideos, ...testimonialVideos]
  const loopStartIndex = totalTestimonialVideos
  const loopEndIndex = totalTestimonialVideos * 2

  useEffect(() => {
    const updateVisibleCount = () => {
      const nextCount = window.innerWidth >= 1280 ? 3 : window.innerWidth >= 768 ? 2 : 1
      setVisibleTestimonialCount(nextCount)
    }

    updateVisibleCount()
    window.addEventListener('resize', updateVisibleCount)
    return () => window.removeEventListener('resize', updateVisibleCount)
  }, [])

  useEffect(() => {
    const interval = setInterval(() => {
      setActiveTestimonialIndex((prev) => {
        const next = prev + 1
        if (next > loopEndIndex) {
          setCarouselTransitionEnabled(false)
          setTimeout(() => {
            setCarouselTransitionEnabled(true)
          }, 50)
          return loopStartIndex
        }
        return next
      })
    }, 4000)
    return () => clearInterval(interval)
  }, [loopEndIndex, loopStartIndex])

  useEffect(() => {
    if (activeTestimonialIndex < loopStartIndex || activeTestimonialIndex >= loopEndIndex) {
      setCarouselTransitionEnabled(false)
      const nextIndex = activeTestimonialIndex < loopStartIndex
        ? activeTestimonialIndex + totalTestimonialVideos
        : activeTestimonialIndex - totalTestimonialVideos
      setActiveTestimonialIndex(nextIndex)
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setCarouselTransitionEnabled(true))
      })
    }
  }, [activeTestimonialIndex, loopStartIndex, loopEndIndex, totalTestimonialVideos])

  const formatImprovement = (improvedBy) => (
    improvedBy === 1 ? 'Improved by 1 grade' : `Improved by ${improvedBy} grades`
  )

  const getPriceValue = (price) => Number(String(price).replace(/[^0-9.]/g, ''))

  const getBundlePrice = (bundle) => {
    return pricingMode === 'cheaper' ? bundle.cheaperPrice : getPriceValue(bundle.price)
  }

  const ultimateOnlyFeatures = [
    'Personalised revision plan',
    'Monthly mock/exam-question review',
    'Weekly progress update to parents',
    'Priority WhatsApp support during agreed hours',
  ]

  const goToPreviousTestimonial = () => {
    setActiveTestimonialIndex((prev) => prev - 1)
  }

  const goToNextTestimonial = () => {
    setActiveTestimonialIndex((prev) => prev + 1)
  }

  const rememberPendingCheckout = (item) => {
    const value = Number(String(item?.price || '').replace(/[^0-9.]/g, ''))
    if (!Number.isFinite(value) || value <= 0) return

    try {
      window.sessionStorage.setItem('myscholaPendingCheckout', JSON.stringify({
        id: item.id,
        name: item.name,
        value,
        currency: 'GBP',
        savedAt: Date.now(),
      }))
    } catch {
      // Tracking storage failures must not block checkout.
    }
  }

  const getMathsScienceEnglishLink = () => {
    return 'https://buy.stripe.com/4gMaEY7FR9x24xJc9vcjS2c'
  }

  const getEnglishScienceLink = () => {
    return 'https://buy.stripe.com/7sY5kE1htbFa8NZa1ncjS2k'
  }

  const getMathsEnglishLink = () => {
    return 'https://buy.stripe.com/bJedRad0b38E2pB3CZcjS2a'
  }

  const getScienceMathsLink = () => {
    return 'https://buy.stripe.com/28E28s9NZfVq3tF8XjcjS2b'
  }

  const getScienceLink = () => {
    return 'https://buy.stripe.com/9B67sM8JVaB65BNc9vcjS2f'
  }

  const getEnglishOnlyLink = () => {
    return 'https://buy.stripe.com/4gM8wQ6BN6kQ7JVgpLcjS2g'
  }

  const getMathsOnlyLink = () => {
    return 'https://buy.stripe.com/aFacN6aS324A7JV8XjcjS2h'
  }

  const getSingleScienceLink = () => {
    return 'https://buy.stripe.com/00w28sgcn9x2d4f7TfcjS2i'
  }

  const getSingleEnglishLink = () => {
    return 'https://buy.stripe.com/3cI9AU6BNcJe2pB8XjcjS2j'
  }

  const getChemistryLink = () => {
    switch (year) {
      case '9':
        return 'https://buy.stripe.com/3cIcN67FR8sY1lx8XjcjS1x'
      case '10':
        return 'https://buy.stripe.com/cNi3cwgcn9x2d4f6PbcjS1y'
      case '11':
        return 'https://buy.stripe.com/4gM7sM3pB24Aggr1uRcjS1z'
      default:
        return 'https://buy.stripe.com/3cIcN67FR8sY1lx8XjcjS1x'
    }
  }

  const getPhysicsLink = () => {
    switch (year) {
      case '9':
        return 'https://buy.stripe.com/28E28s2lx9x24xJb5rcjS1u'
      case '10':
        return 'https://buy.stripe.com/fZu7sMe4faB6aW7gpLcjS1v'
      case '11':
        return 'https://buy.stripe.com/00w9AUgcn8sYfcn7TfcjS1w'
      default:
        return 'https://buy.stripe.com/28E28s2lx9x24xJb5rcjS1u'
    }
  }

  const getBiologyLink = () => {
    switch (year) {
      case '9':
        return 'https://buy.stripe.com/5kQ3cwgcn9x2e8j0qNcjS1r'
      case '10':
        return 'https://buy.stripe.com/dRm9AUbW7fVqc0b0qNcjS1s'
      case '11':
        return 'https://buy.stripe.com/3cI3cw6BN10w2pBehDcjS1t'
      default:
        return 'https://buy.stripe.com/5kQ3cwgcn9x2e8j0qNcjS1r'
    }
  }

  const handleBundleCheckout = (bundleType, bundleOverride = null) => {
    const selectedBundle = bundleOverride || bundles.find((bundle) => bundle.id === bundleType) || packageBundles.find((bundle) => bundle.id === bundleType)
    rememberPendingCheckout(selectedBundle)

    switch (bundleType) {
      case 'maths-science-english':
        window.location.href = getMathsScienceEnglishLink()
        break
      case 'maths-english':
        window.location.href = getMathsEnglishLink()
        break
      case 'english-science':
        window.location.href = getEnglishScienceLink()
        break
      case 'science-maths':
        window.location.href = getScienceMathsLink()
        break
      default:
        goToBooking()
    }
  }

  const handleIndividualCheckout = (subjectType) => {
    const selectedPackage = individualPricing.find((item) => item.id === subjectType)
    rememberPendingCheckout(selectedPackage)

    switch (subjectType) {
      case 'science':
        window.location.href = getScienceLink()
        break
      case 'english-only':
        window.location.href = getEnglishOnlyLink()
        break
      case 'maths-only':
        window.location.href = getMathsOnlyLink()
        break
      case 'single-science':
        window.location.href = getSingleScienceLink()
        break
      case 'single-english':
        window.location.href = getSingleEnglishLink()
        break
      case 'chemistry':
        window.location.href = getChemistryLink()
        break
      case 'physics':
        window.location.href = getPhysicsLink()
        break
      case 'biology':
        window.location.href = getBiologyLink()
        break
      default:
        goToBooking()
    }
  }

  const goToBooking = () => {
    trackLeadConsultation()
    navigate('/booking')
  }

  const bundles = [
    {
      id: 'maths-science-english',
      name: '24 Lesson Bundle',
      subjects: 'English, Maths & Science',
      price: '£66',
      cheaperPrice: 54,
      perLesson: '£11.00 per lesson',
      cheaperPerLesson: '£9 per lesson',
      period: '/week',
      popular: true,
      features: [
        '24 lessons per month / 6 lessons a week',
        'Exam Technique Focused',
        'Unlimited Platform Access',
        'Assessments',
        'All live recordings on the platform',
        'Detailed feedback & Homework',
        'Regular catch up session with parents',
        'Covers Bio, Chem & Phys',
        'Covers Lit & Lang',
      ],
    },
    {
      id: 'english-science',
      name: '20 Lesson Bundle',
      subjects: 'English & Science',
      price: '£60',
      cheaperPrice: 50,
      perLesson: '£12.00 per lesson',
      cheaperPerLesson: '£10 per lesson',
      period: '/week',
      features: [
        '20 lessons per month / 5 lessons a week',
        'Exam Technique Focused',
        'Unlimited Platform Access',
        'Assessments',
        'All live recordings on the platform',
        'Detailed feedback & Homework',
        'Regular catch up session with parents',
        'Covers Lit & Lang',
        'Covers Bio, Chem & Phys',
      ],
    },
  ]

  const individualPricing = [
    {
      id: 'science',
      name: '12 Science Lessons',
      subjects: 'Biology, Chemistry & Physics',
      price: '£39',
      perLesson: '£13.00 per lesson',
      period: '/week',
      features: [
        '12 lessons per month / 3 lessons a week',
        'Exam Technique Focused',
        'Unlimited Platform Access',
        'Assessments',
        'All live recordings on the platform',
        'Detailed feedback & Homework',
        'Regular catch up session with parents',
        'Covers Bio, Chem & Phys',
      ],
    },
    {
      id: 'english-only',
      name: '8 English Lessons',
      subjects: 'Literature & Language',
      price: '£26',
      perLesson: '£13.00 per lesson',
      period: '/week',
      features: [
        '8 lessons per month / 2 lessons a week',
        'Exam Technique Focused',
        'Unlimited Platform Access',
        'Assessments',
        'All live recordings on the platform',
        'Detailed feedback & Homework',
        'Regular catch up session with parents',
        'Covers Lit & Lang',
      ],
    },
    {
      id: 'maths-only',
      name: '4 Maths Lessons',
      subjects: 'Maths only',
      price: '£15',
      perLesson: '£15.00 per lesson',
      period: '/week',
      features: [
        '4 lessons per month / 1 lesson a week',
        'Exam Technique Focused',
        'Unlimited Platform Access',
        'Assessments',
        'All live recordings on the platform',
        'Detailed feedback & Homework',
        'Regular catch up session with parents',
      ],
    },
    {
      id: 'single-science',
      name: 'Single Science Package',
      subjects: 'Focuses on one science only',
      price: '£15',
      perLesson: '£15.00 per lesson',
      period: '/week',
      features: [
        '4 lessons per month / 1 lesson a week',
        'Exam Technique Focused',
        'Unlimited Platform Access',
        'Assessments',
        'All live recordings on the platform',
        'Detailed feedback & Homework',
        'Regular catch up session with parents',
        'Focuses on one science only',
      ],
    },
    {
      id: 'single-english',
      name: 'Single English Package',
      subjects: 'Focuses on either Literature or Language',
      price: '£15',
      perLesson: '£15.00 per lesson',
      period: '/week',
      features: [
        '4 lessons per month / 1 lesson a week',
        'Exam Technique Focused',
        'Unlimited Platform Access',
        'Assessments',
        'All live recordings on the platform',
        'Detailed feedback & Homework',
        'Regular catch up session with parents',
        'Focuses on either Literature or Language',
      ],
    },
  ]

  const packageBundles = [
    {
      id: 'maths-science-english',
      name: '24 Lesson Bundle',
      subjects: 'English, Maths & Science',
      price: '£66',
      period: '/week',
      perLesson: '£11.00 per lesson',
      popular: true,
      features: [
        '24 lessons per month / 6 lessons a week',
        'Exam Technique Focused',
        'Unlimited Platform Access',
        'Assessments',
        'Exam Mastermind Lessons',
        'Detailed feedback',
        'Covers Bio, Chem & Phys',
        'Covers Lit & Lang',
      ],
    },
    {
      id: 'maths-english',
      name: '12 Lesson Bundle',
      subjects: 'Maths & English',
      price: '£39',
      period: '/week',
      perLesson: '£13.00 per lesson',
      features: [
        '12 lessons per month / 3 lessons a week',
        'Exam Technique Focused',
        'Unlimited Platform Access',
        'Assessments',
        'Exam Mastermind Lessons',
        'Detailed feedback',
        'Covers Lit & Lang',
      ],
    },
    {
      id: 'science-maths',
      name: '16 Lesson Bundle',
      subjects: 'Maths & Science',
      price: '£52',
      period: '/week',
      perLesson: '£13.00 per lesson',
      features: [
        '16 lessons per month / 4 lessons a week',
        'Exam Technique Focused',
        'Unlimited Platform Access',
        'Assessments',
        'Exam Mastermind Lessons',
        'Detailed feedback',
        'Covers Bio, Chem & Phys',
      ],
    },
    {
      id: 'english-science',
      name: '20 Lesson Bundle',
      subjects: 'English & Science',
      price: '£60',
      period: '/week',
      perLesson: '£12.00 per lesson',
      features: [
        '20 lessons per month / 5 lessons a week',
        'Exam Technique Focused',
        'Unlimited Platform Access',
        'Assessments',
        'Exam Mastermind Lessons',
        'Detailed feedback',
        'Covers Lit & Lang',
        'Covers Bio, Chem & Phys',
      ],
    },
  ]

  const basicBundleFeatures = [
    '24 lessons per month / 6 lessons a week',
    'Exam Technique Focused',
    'All live recordings on the platform',
    'Unlimited Platform Access',
    'Assessments',
    'Covers Bio, Chem & Phys',
    'Covers Lit & Lang',
  ]

  const courseBundleSupportFeatures = [
    'Detailed feedback & Homework',
    'Priority homework feedback',
    'Regular catch up session with parents',
  ]

  const courseBundles = bundles.filter((bundle) => bundle.id !== 'english-science').flatMap((bundle) => {
    if (!bundle.popular) {
      return [{
        ...bundle,
        baseBundleId: bundle.id,
        tierLabel: 'Bundle',
      }]
    }

    return [
      {
        ...bundle,
        id: `${bundle.id}-basic`,
        baseBundleId: bundle.id,
        name: 'Pass-Booster Plan',
        tierLabel: 'Basic',
        price: '£54',
        perLesson: '£9 per lesson',
        cheaperPrice: null,
        cheaperPerLesson: null,
        isBasic: true,
        popular: false,
        features: [...basicBundleFeatures],
      },
      {
        ...bundle,
        baseBundleId: bundle.id,
        tierLabel: 'Best Value',
        name: 'Grade 7-9 Accelerator',
        cheaperPrice: null,
        cheaperPerLesson: null,
        features: [...basicBundleFeatures, ...courseBundleSupportFeatures],
      },
      {
        ...bundle,
        id: `${bundle.id}-ultimate`,
        baseBundleId: bundle.id,
        tierLabel: 'Ultimate',
        name: 'Complete GCSE Mastery',
        price: '£84',
        cheaperPrice: null,
        cheaperPerLesson: null,
        isUltimate: true,
        popular: false,
        features: [...basicBundleFeatures, ...courseBundleSupportFeatures, ...ultimateOnlyFeatures],
      },
    ]
  })

  const visibleBundles = coursePage
    ? courseBundles
    : packageBundles

  return (
    <div className="public-page package-page min-h-screen bg-white">
      {/* Skip to main content link */}
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-blue-600 focus:text-white focus:rounded-lg">
        Skip to main content
      </a>

      {/* Cohort Banner */}
      <div className="cohort-banner">
        <span className="inline-flex items-center gap-2 animate-pulse">
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
          </span>
          Now Enrolling for New Cohort — Limited Spaces Available
        </span>
      </div>

      {/* Navigation */}
      <nav className="site-nav sticky top-0 z-50" role="navigation" aria-label="Main navigation">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="site-nav-inner">
            <div className="flex items-center">
              <BrandMark className="h-8 w-8 rounded-lg" />
              <span className="ml-2 text-2xl font-bold text-gray-900">MySchola</span>
            </div>

            {/* Desktop Navigation */}
            <div className="hidden md:flex justify-center">
              <div className="flex items-center space-x-8">
                <a href="/" className="text-gray-700 hover:text-blue-600 transition">Home</a>
                <a href="/#how-it-works" className="text-gray-700 hover:text-blue-600 transition">How It Works</a>
                <a href="/#subjects" className="text-gray-700 hover:text-blue-600 transition">Subjects</a>
                <a href="/#testimonials" className="text-gray-700 hover:text-blue-600 transition">Testimonials</a>
                <a href="/#faq" className="text-gray-700 hover:text-blue-600 transition">FAQ</a>
              </div>
            </div>

            <div className="flex items-center justify-end">
              <div className="hidden md:flex items-center space-x-4">
                <Link
                  to="/login"
                  className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 transition focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 inline-flex items-center"
                  aria-label="Log in"
                >
                  Log In
                </Link>
                <a
                  href="https://wa.me/447344193804"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={trackLeadWhatsApp}
                  className="bg-green-500 text-white px-6 py-2 rounded-lg hover:bg-green-600 transition focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 inline-flex items-center gap-2"
                  aria-label="Contact us on WhatsApp"
                >
                  <MessageCircle className="h-5 w-5" aria-hidden="true" />
                  Contact Us
                </a>
              </div>

              {/* Mobile menu button */}
              <button
                className="md:hidden p-2 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 rounded"
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                aria-label={isMobileMenuOpen ? "Close menu" : "Open menu"}
                aria-expanded={isMobileMenuOpen}
                aria-controls="mobile-menu"
              >
                {isMobileMenuOpen ? <X className="h-6 w-6" aria-hidden="true" /> : <Menu className="h-6 w-6" aria-hidden="true" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Navigation */}
        {isMobileMenuOpen && (
          <div id="mobile-menu" className="md:hidden bg-white border-t" role="menu" aria-label="Mobile navigation menu">
            <div className="px-4 pt-2 pb-3 space-y-1">
              <a href="/" className="block px-3 py-2 text-gray-700 hover:bg-gray-50" role="menuitem">Home</a>
              <a href="/#how-it-works" className="block px-3 py-2 text-gray-700 hover:bg-gray-50" role="menuitem">How It Works</a>
              <a href="/#subjects" className="block px-3 py-2 text-gray-700 hover:bg-gray-50" role="menuitem">Subjects</a>
              <a href="/#testimonials" className="block px-3 py-2 text-gray-700 hover:bg-gray-50" role="menuitem">Testimonials</a>
              <a href="/#faq" className="block px-3 py-2 text-gray-700 hover:bg-gray-50" role="menuitem">FAQ</a>
              <Link
                to="/login"
                className="block px-3 py-2 bg-blue-600 text-white rounded-lg text-center hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2"
                role="menuitem"
              >
                Log In
              </Link>
              <a
                href="https://wa.me/447344193804"
                target="_blank"
                rel="noopener noreferrer"
                onClick={trackLeadWhatsApp}
                className="block px-3 py-2 bg-green-500 text-white rounded-lg text-center hover:bg-green-600 focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2"
                aria-label="Contact us on WhatsApp"
                role="menuitem"
              >
                <span className="inline-flex items-center gap-2">
                  <MessageCircle className="h-5 w-5" aria-hidden="true" />
                  Contact Us
                </span>
              </a>
            </div>
          </div>
        )}
      </nav>

      <main id="main-content">
        {/* Hero Section */}
        <section className={`${coursePage ? 'pt-24 pb-6' : 'pt-32 pb-16'} px-4 sm:px-6 lg:px-8 bg-gradient-to-br from-blue-50 to-indigo-100`} aria-label="Package hero section">
          <div className="max-w-7xl mx-auto text-center">
            <p className={`${coursePage ? 'mb-2 text-sm' : 'mb-4 text-lg sm:text-xl'} font-keyword text-blue-600 font-semibold`}>
              Year {year} Course
            </p>
            <h1 className={`${coursePage ? 'mb-2 text-3xl sm:text-4xl' : 'mb-6 text-4xl sm:text-5xl md:text-6xl'} font-extrabold tracking-tight text-gray-900`}>
              Choose Your{' '}
              <span className="font-keyword text-blue-600">{coursePage ? 'GCSE Package' : 'Group Learning Package'}</span>
            </h1>
            {!coursePage && (
              <p className="text-lg sm:text-xl text-gray-600 max-w-3xl mx-auto mb-8">
                Flexible pricing options tailored for Year {year} students. All packages include expert tutoring, detailed feedback, and exam preparation.
              </p>
            )}
            <Link
              to="/courses"
              className={`${coursePage ? 'text-sm' : 'text-base'} inline-flex items-center gap-2 font-semibold text-blue-600 transition hover:text-blue-700`}
            >
              <ArrowLeft className="h-5 w-5" />
              Back to Year Selection
            </Link>
          </div>
        </section>

        {/* Bundle Packages */}
        <section className={`${coursePage ? 'py-6' : 'py-16'} px-4 sm:px-6 lg:px-8`} aria-labelledby="bundles-heading">
          <div className="max-w-7xl mx-auto">
            {coursePage ? (
              <h2 id="bundles-heading" className="sr-only">Choose your package</h2>
            ) : (
              <div className="max-w-3xl mx-auto text-center mb-8">
                <h2 id="bundles-heading" className="text-3xl sm:text-4xl font-bold text-gray-900">
                  Bundle Packages
                </h2>
              </div>
            )}

            <div className={`${coursePage ? 'mb-6' : 'hidden'} max-w-xl mx-auto rounded-2xl border border-blue-100 bg-blue-50/70 p-2 shadow-sm`}>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Choose package pricing option">
                <button
                  type="button"
                  aria-pressed={pricingMode === (coursePage ? 'bundle' : 'best')}
                  onClick={() => setPricingMode(coursePage ? 'bundle' : 'best')}
                  className={`flex min-h-[68px] flex-col items-center justify-center rounded-xl px-4 py-3 text-sm sm:text-base font-bold transition ${
                    pricingMode === (coursePage ? 'bundle' : 'best')
                      ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20'
                      : 'text-blue-900 hover:bg-white'
                  }`}
                >
                  {coursePage ? 'Bundle' : 'Best Price'}
                  <span className={`block text-xs font-medium mt-0.5 ${pricingMode === (coursePage ? 'bundle' : 'best') ? 'text-blue-100' : 'text-blue-700'}`}>
                    {coursePage ? 'Multi-subject support' : 'Full support included'}
                  </span>
                </button>
                <button
                  type="button"
                  aria-pressed={pricingMode === (coursePage ? 'single' : 'cheaper')}
                  onClick={() => setPricingMode(coursePage ? 'single' : 'cheaper')}
                  className={`flex min-h-[68px] flex-col items-center justify-center rounded-xl px-4 py-3 text-sm sm:text-base font-bold transition ${
                    pricingMode === (coursePage ? 'single' : 'cheaper')
                      ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20'
                      : 'text-blue-900 hover:bg-white'
                  }`}
                >
                  {coursePage ? 'Single Subject' : 'Cheaper Option'}
                  <span className={`block text-xs font-medium mt-0.5 ${pricingMode === (coursePage ? 'single' : 'cheaper') ? 'text-blue-100' : 'text-blue-700'}`}>
                    {coursePage ? 'Choose one subject' : 'Save £4 per week'}
                  </span>
                </button>
              </div>
            </div>

            {(!coursePage || pricingMode === 'bundle') && (
              <div className={`mx-auto grid w-full items-stretch ${coursePage ? 'max-w-6xl gap-4 lg:gap-5 xl:grid-cols-3' : 'max-w-6xl gap-6 lg:gap-8 md:grid-cols-3'} sm:grid-cols-2`}>
              {visibleBundles.map((bundle, idx) => (
                <div
                  key={`${bundle.id}-${idx}`}
                  className={`relative flex flex-col rounded-2xl ${coursePage ? 'p-5 sm:p-6' : 'p-6 sm:p-8'} ${
                    coursePage && !bundle.isUltimate
                      ? 'border-2 border-gray-200 bg-white text-gray-900 hover:border-blue-400'
                      : bundle.popular
                      ? 'bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-2xl md:scale-105'
                      : bundle.isUltimate
                        ? 'bg-gradient-to-br from-slate-900 to-indigo-950 text-white shadow-2xl border border-indigo-500/30'
                        : 'bg-white border-2 border-gray-200 text-gray-900 hover:border-blue-400'
                  } transition-all duration-300`}
                >
                  {bundle.popular && (
                    <div className="absolute -top-4 left-1/2 -translate-x-1/2 rounded-full bg-yellow-400 px-4 py-1 text-sm font-bold text-yellow-900">
                      {coursePage ? 'BEST VALUE' : 'MOST POPULAR'}
                    </div>
                  )}
                  <h3 className={`${coursePage ? 'text-lg' : 'text-xl'} mb-1 font-bold ${bundle.isUltimate || (!coursePage && bundle.popular) ? 'text-white' : 'text-gray-900'}`}>
                    {bundle.name}
                  </h3>
                  <p className={`mb-3 text-sm ${!coursePage && bundle.popular ? 'text-blue-100' : bundle.isUltimate ? 'text-indigo-200' : 'text-gray-500'}`}>
                    {bundle.tierLabel ? `${bundle.tierLabel} · ${bundle.subjects}` : bundle.subjects}
                  </p>
                  <div className="mb-2">
                    <span className={`${coursePage ? 'text-3xl' : 'text-4xl'} font-extrabold ${bundle.isUltimate || (!coursePage && bundle.popular) ? 'text-white' : 'text-gray-900'}`}>
                      {coursePage ? `£${getBundlePrice(bundle)}` : bundle.price}
                    </span>
                    <span className={`text-lg ${!coursePage && bundle.popular ? 'text-blue-200' : bundle.isUltimate ? 'text-indigo-200' : 'text-gray-500'}`}>
                      {bundle.period}
                    </span>
                  </div>
                  {!coursePage && bundle.perLesson && (
                    <div className="mb-2 text-sm font-bold text-green-600">
                      {bundle.perLesson}
                    </div>
                  )}
                  {pricingMode === 'cheaper' && (
                    <div className={`flex items-center gap-2 mb-1 text-sm ${bundle.popular ? 'text-blue-100' : 'text-gray-500'}`}>
                      <span className="line-through">{bundle.price}</span>
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${bundle.popular ? 'bg-white/20 text-white' : 'bg-green-100 text-green-700'}`}>
                        £{getPriceValue(bundle.price) - bundle.cheaperPrice} less
                      </span>
                    </div>
                  )}
                  <ul className={`${coursePage ? 'space-y-1.5' : 'space-y-3'} mb-4 flex-grow`}>
                    {bundle.features.map((feature, fidx) => (
                      <li
                        key={fidx}
                        className={`group flex items-start ${coursePage ? 'min-h-6 gap-2' : 'gap-3'}`}
                      >
                        <Check className={`${coursePage ? 'h-5 w-5' : 'h-5 w-5'} mt-0.5 flex-shrink-0 transition-transform duration-200 group-hover:scale-110 ${bundle.isUltimate || (!coursePage && bundle.popular) ? 'text-green-300' : 'text-green-500'}`} strokeWidth={3} aria-hidden="true" />
                        <span className={`${coursePage ? 'text-xs leading-4' : 'text-sm'} ${!coursePage && bundle.popular ? 'text-blue-50' : bundle.isUltimate ? 'text-indigo-50' : 'text-gray-700'}`}>
                          {feature}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => coursePage && bundle.isBasic
                      ? goToBooking()
                      : pricingMode === 'best' || coursePage
                        ? handleBundleCheckout(bundle.id, coursePage ? bundle : null)
                        : goToBooking()}
                    className="w-full py-3 rounded-lg font-semibold transition focus:outline-none focus:ring-2 focus:ring-offset-2 min-h-[44px] touch-manipulation bg-blue-600 text-white hover:bg-blue-700 focus:ring-blue-600"
                  >
                    {coursePage ? 'Try 7 Days for £15' : 'Buy GCSE Tuition Package'}
                  </button>
                </div>
              ))}
              </div>
            )}

            {coursePage && pricingMode === 'bundle' && (
              <div className="mx-auto mt-5 max-w-3xl">
                <a
                  href="https://wa.me/447344193804?text=I%27d%20like%20to%20customise%20my%20GCSE%20tuition%20bundle"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={trackLeadWhatsApp}
                  className="group flex min-h-[72px] items-center gap-3 rounded-2xl border-2 border-blue-100 bg-white px-5 py-4 text-left shadow-sm transition hover:border-blue-400 hover:bg-blue-50/50 focus:outline-none focus:ring-4 focus:ring-blue-200"
                  aria-label="Customise your bundle on WhatsApp"
                >
                  <MessageCircle className="h-5 w-5 flex-shrink-0 text-blue-600" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-bold text-slate-900">Customise your bundle</span>
                    <span className="mt-1 block text-sm font-normal text-slate-500">Contact us for custom subject plans</span>
                  </span>
                  <span className="flex-shrink-0 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition group-hover:bg-blue-700">
                    Message us
                  </span>
                </a>
              </div>
            )}

          </div>
        </section>

        {/* Individual Pricing */}
        {(!coursePage || pricingMode === 'single') && (
        <section className="py-16 px-4 sm:px-6 lg:px-8 bg-white" aria-labelledby="individual-heading">
          <div className="max-w-7xl mx-auto">
            <h2 id="individual-heading" className="text-3xl sm:text-4xl font-bold text-center text-gray-900 mb-12">
              {coursePage ? 'Single Subject Pricing' : 'Individual Subject Pricing'}
            </h2>
            <div className="grid md:grid-cols-3 gap-6">
              {individualPricing.map((item, idx) => (
                <div
                  key={idx}
                  className="bg-white rounded-2xl p-6 sm:p-8 border-2 border-gray-200 hover:border-blue-400 transition-all duration-300 flex flex-col"
                >
                  <h3 className="text-xl font-bold text-gray-900 mb-1">{item.name}</h3>
                  <p className="text-sm text-gray-500 mb-4">{item.subjects}</p>
                  <div className="mb-2">
                    <span className="text-4xl font-extrabold text-gray-900">{item.price}</span>
                    <span className="text-lg text-gray-500">{item.period}</span>
                  </div>
                  {item.perLesson && (
                    <div className="text-sm font-bold text-green-600 mb-2">
                      {item.perLesson}
                    </div>
                  )}
                  <ul className="space-y-3 mb-8 flex-grow">
                    {item.features.map((feature, fidx) => (
                      <li key={fidx} className="group flex items-start gap-3">
                        <Check className="mt-0.5 h-5 w-5 flex-shrink-0 text-green-500 transition-transform duration-200 group-hover:scale-110" strokeWidth={3} aria-hidden="true" />
                        <span className="text-sm text-gray-700">{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => item.id ? handleIndividualCheckout(item.id) : goToBooking}
                    className="w-full py-3 rounded-lg font-semibold bg-blue-600 text-white hover:bg-blue-700 transition focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 min-h-[44px] touch-manipulation"
                  >
                    Buy GCSE Tuition Package
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>
        )}

        {/* Testimonials Section */}
        <section className="py-20 px-4 sm:px-6 lg:px-8 bg-white" aria-labelledby="testimonials-heading">
          <div className="max-w-6xl mx-auto text-center">
            <h2 id="testimonials-heading" className="text-4xl font-bold mb-4 text-gray-900">
              Testimonials from Students
            </h2>
            <p className="text-gray-600 mb-12">Short clips from students, with the subject and grade improvements below.</p>

            <div className="relative sm:grid sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center sm:gap-4">
              <button
                type="button"
                onClick={goToPreviousTestimonial}
                className="hidden sm:flex items-center justify-center h-12 w-12 rounded-full border border-slate-200 bg-white/95 text-blue-700 shadow-lg transition hover:bg-blue-600 hover:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2"
                aria-label="Previous testimonial videos"
                title="Previous"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div className="overflow-hidden sm:col-start-2">
                <div
                  className={`flex ${carouselTransitionEnabled ? 'transition-transform duration-500 ease-out' : ''} will-change-transform`}
                  style={{ transform: `translateX(-${activeTestimonialIndex * (100 / visibleTestimonialCount)}%)` }}
                >
                  {loopedTestimonialVideos.map((video, index) => {
                    const centerOffset = Math.floor(visibleTestimonialCount / 2)
                    const isCenter = index === activeTestimonialIndex + centerOffset

                    return (
                      <div key={`${video.id}-${index}`} className="flex-shrink-0 px-3" style={{ width: `${100 / visibleTestimonialCount}%` }}>
                        <div
                          className={`h-full rounded-2xl border border-slate-200 bg-white transition-all duration-500 ${isCenter ? 'shadow-2xl scale-100 opacity-100' : 'shadow-md scale-95 opacity-60'}`}
                        >
                          <TestimonialVideo
                            src={video.src}
                            className="w-full h-auto rounded-t-2xl"
                          />
                          <div className="p-4 text-center">
                            <p className="text-lg font-semibold text-gray-900">{video.name}</p>
                            <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-xs font-semibold">
                              <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-slate-700">
                                {video.subjects.join(' / ')}
                              </span>
                              <span className="inline-flex items-center rounded-full bg-blue-50 px-3 py-1 text-blue-700">
                                {video.improvementLabel || formatImprovement(video.improvedBy)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
              <button
                type="button"
                onClick={goToNextTestimonial}
                className="hidden sm:flex items-center justify-center h-12 w-12 rounded-full border border-slate-200 bg-white/95 text-blue-700 shadow-lg transition hover:bg-blue-600 hover:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2"
                aria-label="Next testimonial videos"
                title="Next"
              >
                <ArrowRight className="h-5 w-5" />
              </button>
              <div className="flex items-center justify-between sm:hidden mt-4 px-2">
                <button
                  type="button"
                  onClick={goToPreviousTestimonial}
                  className="flex items-center justify-center h-10 w-10 rounded-full border border-slate-200 bg-white/95 text-blue-700 shadow-lg transition hover:bg-blue-600 hover:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2"
                  aria-label="Previous testimonial videos"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={goToNextTestimonial}
                  className="flex items-center justify-center h-10 w-10 rounded-full border border-slate-200 bg-white/95 text-blue-700 shadow-lg transition hover:bg-blue-600 hover:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2"
                  aria-label="Next testimonial videos"
                >
                  <ArrowRight className="h-5 w-5" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <SiteFooter />
      <footer className="legacy-route-footer bg-gray-900 text-white py-12 px-4 sm:px-6 lg:px-8" role="contentinfo">
        <div className="max-w-7xl mx-auto">
          <div className="grid md:grid-cols-4 gap-8 mb-8">
            <div>
              <div className="flex items-center mb-4">
                <BrandMark className="h-8 w-8 rounded-lg" />
                <span className="ml-2 text-2xl font-bold">MySchola</span>
              </div>
              <p className="text-gray-400">Expert GCSE tutoring for Years 9-11 via Zoom.</p>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Quick Links</h4>
              <ul className="space-y-2 text-gray-400" role="list">
                <li><Link to="/" className="hover:text-white transition">Home</Link></li>
                <li><Link to="/courses" className="hover:text-white transition">Courses</Link></li>
                <li><a href="/#how-it-works" className="hover:text-white transition">How It Works</a></li>
                <li><a href="/#testimonials" className="hover:text-white transition">Testimonials</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Legal</h4>
              <ul className="space-y-2 text-gray-400" role="list">
                <li><Link to="/privacy-policy" className="hover:text-white transition">Privacy Policy</Link></li>
                <li><Link to="/refund-cancellation-policy" className="hover:text-white transition">Refund & Cancellation Policy</Link></li>
                <li><a href="/#faq" className="hover:text-white transition">FAQ</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Contact</h4>
              <ul className="space-y-2 text-gray-400" role="list">
                <li><a href="mailto:support@myschola.uk" className="hover:text-white transition">support@myschola.uk</a></li>
                <li><a href="tel:+447344193804" className="hover:text-white transition">+44 7344 193804</a></li>
                <li>
                  <a
                    href="https://wa.me/447344193804"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={trackLeadWhatsApp}
                    className="text-green-400 hover:text-green-300 transition inline-flex items-center gap-2"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Contact Us on WhatsApp
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={goToBooking}
                    className="bg-blue-600 text-white px-4 py-2.5 rounded-lg hover:bg-blue-700 active:bg-blue-800 transition inline-block mt-2 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 min-h-[44px] touch-manipulation text-sm sm:text-base"
                    aria-label="Book a consultation"
                  >
                    Book Consultation
                  </button>
                </li>
              </ul>
            </div>
          </div>
          <div className="border-t border-gray-800 pt-8 text-center text-gray-400">
            <p>&copy; {new Date().getFullYear()} MySchola Limited. All rights reserved. Tutoring for Years 9-11.</p>
          </div>
        </div>
      </footer>

      {/* Floating WhatsApp Button */}
      <a
        href="https://wa.me/447344193804"
        target="_blank"
        rel="noopener noreferrer"
        onClick={trackLeadWhatsApp}
        className="floating-whatsapp fixed bottom-4 right-4 sm:bottom-6 sm:right-6 bg-green-500 text-white p-3 sm:p-4 rounded-full shadow-2xl hover:bg-green-600 active:bg-green-700 transition-all duration-300 hover:scale-110 active:scale-95 z-50 focus:outline-none focus:ring-4 focus:ring-green-300 min-w-[56px] min-h-[56px] flex items-center justify-center touch-manipulation"
        aria-label="Contact us on WhatsApp"
      >
        <MessageCircle className="h-5 w-5 sm:h-6 sm:w-6" />
      </a>
    </div>
  )
}

export default Package
