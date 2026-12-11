import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle, ArrowLeft } from 'lucide-react'
import { trackPurchase } from '../utils/metaPixel'
import BrandMark from '../components/BrandMark'

function PaymentSuccess() {
  useEffect(() => {
    try {
      const storedCheckout = window.sessionStorage.getItem('myscholaPendingCheckout')
      const checkout = storedCheckout ? JSON.parse(storedCheckout) : null
      trackPurchase(checkout || { currency: 'GBP' })
      window.sessionStorage.removeItem('myscholaPendingCheckout')
    } catch {
      trackPurchase({ currency: 'GBP' })
    }
  }, [])

  return (
    <div className="product-page payment-success min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="max-w-md w-full text-center">
        <div className="bg-white rounded-2xl shadow-lg p-8 md:p-10">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle className="h-10 w-10 text-green-600" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Payment confirmed</h1>
          <p className="text-gray-600 mb-6">
            Thank you for your purchase. You will receive a confirmation email shortly with your receipt and next steps.
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 transition focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            Back to home
          </Link>
        </div>
        <div className="mt-6 flex items-center justify-center gap-2 text-gray-500">
          <BrandMark className="h-5 w-5 rounded-md" />
          <span className="text-sm">MySchola</span>
        </div>
      </div>
    </div>
  )
}

export default PaymentSuccess
