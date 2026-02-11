'use client'

import { useState, useEffect, useRef } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import { Phone, PhoneOff, Activity, Calendar, Users, FileText, Upload, Trash2, Download, Search, Filter, Plus, CheckCircle, Clock, AlertCircle, Mic, MicOff, Hotel, Database } from 'lucide-react'
import { uploadAndTrainDocument, getDocuments, deleteDocuments, type RAGDocument } from '@/lib/ragKnowledgeBase'

const THEME_VARS = {
  '--background': '35 29% 95%',
  '--foreground': '30 22% 14%',
  '--card': '35 29% 92%',
  '--card-foreground': '30 22% 14%',
  '--popover': '35 29% 90%',
  '--popover-foreground': '30 22% 14%',
  '--primary': '27 61% 26%',
  '--primary-foreground': '35 29% 98%',
  '--secondary': '35 20% 88%',
  '--secondary-foreground': '30 22% 18%',
  '--accent': '43 75% 38%',
  '--accent-foreground': '35 29% 98%',
  '--destructive': '0 84% 60%',
  '--destructive-foreground': '0 0% 98%',
  '--muted': '35 15% 85%',
  '--muted-foreground': '30 20% 45%',
  '--border': '27 61% 26%',
  '--input': '35 15% 75%',
  '--ring': '27 61% 26%',
} as React.CSSProperties

const VOICE_AGENT_ID = '698cb7c653be4f08a4121617'
const RAG_ID = '698cb7aa8a48476ced101ecb'

interface BookingData {
  id: string
  guest_name: string
  contact_info: string
  room_type: string
  checkin_date: string
  checkout_date: string
  special_requests: string
  inquiry_type: 'booking' | 'inquiry'
  conversation_summary: string
  booking_date: string
  status: 'confirmed' | 'pending'
  transcript?: Array<{ role: 'guest' | 'ai'; text: string; timestamp: string }>
}

interface VoiceSession {
  wsUrl: string
  sampleRate: number
}

interface TranscriptMessage {
  role: 'guest' | 'ai'
  text: string
  timestamp: string
}

function AudioVisualizer({ isActive }: { isActive: boolean }) {
  return (
    <div className="flex items-center justify-center gap-1 h-12">
      {[1, 2, 3, 4, 5].map((i) => (
        <div
          key={i}
          className={`w-2 rounded-full bg-accent transition-all duration-300 ${
            isActive ? 'animate-pulse' : 'h-2'
          }`}
          style={{
            height: isActive ? `${Math.random() * 40 + 10}px` : '8px',
            animationDelay: `${i * 0.1}s`,
          }}
        />
      ))}
    </div>
  )
}

function formatDate(dateString: string): string {
  if (!dateString) return 'N/A'
  try {
    return new Date(dateString).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  } catch {
    return dateString
  }
}

function formatTime(dateString: string): string {
  if (!dateString) return 'N/A'
  try {
    return new Date(dateString).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
  } catch {
    return dateString
  }
}

export default function Home() {
  const [sampleData, setSampleData] = useState(false)
  const [bookings, setBookings] = useState<BookingData[]>([])
  const [selectedBooking, setSelectedBooking] = useState<BookingData | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'confirmed' | 'pending'>('all')
  const [roomTypeFilter, setRoomTypeFilter] = useState<'all' | 'deluxe' | 'suite' | 'standard'>('all')

  // Voice state
  const [voiceSession, setVoiceSession] = useState<VoiceSession | null>(null)
  const [isCallActive, setIsCallActive] = useState(false)
  const [isConnecting, setIsConnecting] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [transcript, setTranscript] = useState<TranscriptMessage[]>([])
  const [audioLevel, setAudioLevel] = useState(0)

  // Knowledge Base state
  const [documents, setDocuments] = useState<RAGDocument[]>([])
  const [uploadingDoc, setUploadingDoc] = useState(false)
  const [kbLoading, setKbLoading] = useState(false)
  const [hotelDetails, setHotelDetails] = useState({
    rooms: '',
    rates: '',
    amenities: '',
    policies: '',
  })
  const [faqs, setFaqs] = useState<Array<{ question: string; answer: string }>>([])

  // WebSocket and audio refs
  const wsRef = useRef<WebSocket | null>(null)
  const mediaStreamRef = useRef<MediaStream | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const processorRef = useRef<ScriptProcessorNode | null>(null)
  const audioQueueRef = useRef<ArrayBuffer[]>([])
  const isPlayingRef = useRef(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Load sample data
  useEffect(() => {
    if (sampleData) {
      const now = new Date()
      const tomorrow = new Date(now)
      tomorrow.setDate(tomorrow.getDate() + 1)
      const nextWeek = new Date(now)
      nextWeek.setDate(nextWeek.getDate() + 7)

      setBookings([
        {
          id: '1',
          guest_name: 'Sarah Johnson',
          contact_info: 'sarah.j@email.com | +1-555-0123',
          room_type: 'Deluxe Suite',
          checkin_date: tomorrow.toISOString(),
          checkout_date: new Date(tomorrow.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString(),
          special_requests: 'Early check-in, ocean view preferred',
          inquiry_type: 'booking',
          conversation_summary: 'Guest booked a 3-night stay in deluxe suite. Requested early check-in at 12 PM and ocean view room.',
          booking_date: now.toISOString(),
          status: 'confirmed',
          transcript: [
            { role: 'guest', text: 'Hello, I would like to book a room for next week.', timestamp: now.toISOString() },
            { role: 'ai', text: 'Welcome! I would be happy to help you with your reservation. What dates are you looking at?', timestamp: now.toISOString() },
            { role: 'guest', text: 'I need a room from tomorrow for 3 nights. Do you have ocean view rooms?', timestamp: now.toISOString() },
            { role: 'ai', text: 'Yes, we have deluxe suites with ocean views available. Would you like me to book that for you?', timestamp: now.toISOString() },
          ],
        },
        {
          id: '2',
          guest_name: 'Michael Chen',
          contact_info: 'mchen@company.com | +1-555-0456',
          room_type: 'Executive Suite',
          checkin_date: nextWeek.toISOString(),
          checkout_date: new Date(nextWeek.getTime() + 5 * 24 * 60 * 60 * 1000).toISOString(),
          special_requests: 'Quiet floor, business amenities',
          inquiry_type: 'booking',
          conversation_summary: 'Corporate booking for 5-night stay. Requires quiet room and business center access.',
          booking_date: now.toISOString(),
          status: 'confirmed',
        },
        {
          id: '3',
          guest_name: 'Emily Rodriguez',
          contact_info: 'emily.r@email.com | +1-555-0789',
          room_type: 'Standard Room',
          checkin_date: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000).toISOString(),
          checkout_date: new Date(now.getTime() + 4 * 24 * 60 * 60 * 1000).toISOString(),
          special_requests: 'None',
          inquiry_type: 'booking',
          conversation_summary: 'Standard 2-night booking, no special requests.',
          booking_date: now.toISOString(),
          status: 'pending',
        },
      ])

      setFaqs([
        { question: 'What is your check-in time?', answer: 'Standard check-in time is 3:00 PM. Early check-in is available upon request.' },
        { question: 'Do you offer airport shuttle?', answer: 'Yes, we provide complimentary airport shuttle service. Please inform us of your arrival time.' },
        { question: 'Is parking available?', answer: 'Yes, we offer valet parking for $30/day and self-parking for $20/day.' },
      ])

      setHotelDetails({
        rooms: 'Deluxe Suite, Executive Suite, Standard Room, Ocean View Suite',
        rates: 'Deluxe Suite: $299/night, Executive Suite: $399/night, Standard Room: $179/night',
        amenities: 'Spa, Fitness Center, Pool, Restaurant, Business Center, Concierge',
        policies: 'Check-in: 3PM, Check-out: 11AM, Cancellation: 24 hours notice',
      })
    } else {
      setBookings([])
      setFaqs([])
      setHotelDetails({ rooms: '', rates: '', amenities: '', policies: '' })
    }
  }, [sampleData])

  // Load documents on mount
  useEffect(() => {
    loadDocuments()
  }, [])

  const loadDocuments = async () => {
    setKbLoading(true)
    const result = await getDocuments(RAG_ID)
    if (result.success && Array.isArray(result.documents)) {
      setDocuments(result.documents)
    }
    setKbLoading(false)
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setUploadingDoc(true)
    const result = await uploadAndTrainDocument(RAG_ID, file)
    if (result.success) {
      await loadDocuments()
    }
    setUploadingDoc(false)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleDeleteDocument = async (fileName: string) => {
    const result = await deleteDocuments(RAG_ID, [fileName])
    if (result.success) {
      setDocuments((prev) => prev.filter((doc) => doc.fileName !== fileName))
    }
  }

  const handleSaveHotelDetails = async () => {
    const detailsText = `
HOTEL INFORMATION

Room Types:
${hotelDetails.rooms}

Rates:
${hotelDetails.rates}

Amenities:
${hotelDetails.amenities}

Policies:
${hotelDetails.policies}
    `
    const blob = new Blob([detailsText], { type: 'text/plain' })
    const file = new File([blob], 'hotel-details.txt', { type: 'text/plain' })

    setUploadingDoc(true)
    const result = await uploadAndTrainDocument(RAG_ID, file)
    if (result.success) {
      await loadDocuments()
    }
    setUploadingDoc(false)
  }

  const handleSaveFAQs = async () => {
    const faqText = faqs
      .map((faq, i) => `Q${i + 1}: ${faq.question}\nA${i + 1}: ${faq.answer}`)
      .join('\n\n')
    const blob = new Blob([faqText], { type: 'text/plain' })
    const file = new File([blob], 'hotel-faqs.txt', { type: 'text/plain' })

    setUploadingDoc(true)
    const result = await uploadAndTrainDocument(RAG_ID, file)
    if (result.success) {
      await loadDocuments()
    }
    setUploadingDoc(false)
  }

  const startVoiceCall = async () => {
    setIsConnecting(true)
    setTranscript([])

    try {
      // Step 1: POST to session start
      const response = await fetch('https://voice-sip.studio.lyzr.ai/session/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId: VOICE_AGENT_ID }),
      })

      const data = await response.json()
      const session: VoiceSession = {
        wsUrl: data.wsUrl,
        sampleRate: data.audioConfig?.sampleRate ?? 24000,
      }
      setVoiceSession(session)

      // Step 2: Connect WebSocket
      const ws = new WebSocket(session.wsUrl)
      wsRef.current = ws

      ws.onopen = async () => {
        setIsCallActive(true)
        setIsConnecting(false)

        // Step 3: Setup microphone
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        mediaStreamRef.current = stream

        const audioContext = new AudioContext({ sampleRate: session.sampleRate })
        audioContextRef.current = audioContext
        const source = audioContext.createMediaStreamSource(stream)
        const processor = audioContext.createScriptProcessor(4096, 1, 1)
        processorRef.current = processor

        processor.onaudioprocess = (e) => {
          if (isMuted || ws.readyState !== WebSocket.OPEN) return

          const inputData = e.inputBuffer.getChannelData(0)
          const pcm16 = new Int16Array(inputData.length)
          for (let i = 0; i < inputData.length; i++) {
            pcm16[i] = Math.max(-32768, Math.min(32767, inputData[i] * 32768))
          }

          const base64Audio = btoa(String.fromCharCode(...new Uint8Array(pcm16.buffer)))
          ws.send(JSON.stringify({
            type: 'audio',
            audio: base64Audio,
            sampleRate: session.sampleRate,
          }))

          // Calculate audio level
          const rms = Math.sqrt(inputData.reduce((sum, val) => sum + val * val, 0) / inputData.length)
          setAudioLevel(Math.min(100, rms * 1000))
        }

        source.connect(processor)
        processor.connect(audioContext.destination)
      }

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data)

          if (msg.type === 'audio' && msg.audio) {
            playAudioChunk(msg.audio, session.sampleRate)
          } else if (msg.type === 'transcript' && msg.text) {
            const newTranscript: TranscriptMessage = {
              role: msg.role === 'agent' ? 'ai' : 'guest',
              text: msg.text,
              timestamp: new Date().toISOString(),
            }
            setTranscript((prev) => [...prev, newTranscript])
          } else if (msg.type === 'error') {
            console.error('Voice error:', msg.message)
          }
        } catch (err) {
          console.error('Message parse error:', err)
        }
      }

      ws.onerror = (error) => {
        console.error('WebSocket error:', error)
        endVoiceCall()
      }

      ws.onclose = () => {
        endVoiceCall()
      }
    } catch (error) {
      console.error('Voice call error:', error)
      setIsConnecting(false)
    }
  }

  const playAudioChunk = async (base64Audio: string, sampleRate: number) => {
    try {
      const binaryString = atob(base64Audio)
      const bytes = new Uint8Array(binaryString.length)
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i)
      }

      audioQueueRef.current.push(bytes.buffer)

      if (!isPlayingRef.current) {
        playNextAudioChunk(sampleRate)
      }
    } catch (error) {
      console.error('Audio playback error:', error)
    }
  }

  const playNextAudioChunk = async (sampleRate: number) => {
    if (audioQueueRef.current.length === 0) {
      isPlayingRef.current = false
      return
    }

    isPlayingRef.current = true
    const audioData = audioQueueRef.current.shift()
    if (!audioData) return

    const audioContext = new AudioContext({ sampleRate })
    const int16Array = new Int16Array(audioData)
    const float32Array = new Float32Array(int16Array.length)

    for (let i = 0; i < int16Array.length; i++) {
      float32Array[i] = int16Array[i] / 32768
    }

    const audioBuffer = audioContext.createBuffer(1, float32Array.length, sampleRate)
    audioBuffer.getChannelData(0).set(float32Array)

    const source = audioContext.createBufferSource()
    source.buffer = audioBuffer
    source.connect(audioContext.destination)
    source.onended = () => playNextAudioChunk(sampleRate)
    source.start()
  }

  const endVoiceCall = () => {
    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop())
      mediaStreamRef.current = null
    }

    if (processorRef.current) {
      processorRef.current.disconnect()
      processorRef.current = null
    }

    if (audioContextRef.current) {
      audioContextRef.current.close()
      audioContextRef.current = null
    }

    audioQueueRef.current = []
    isPlayingRef.current = false

    setIsCallActive(false)
    setIsConnecting(false)
    setAudioLevel(0)
    setVoiceSession(null)

    // Create booking from transcript if conversation happened
    if (transcript.length > 4) {
      const guestMessages = transcript.filter((t) => t.role === 'guest').map((t) => t.text).join(' ')
      const hasBookingIntent = guestMessages.toLowerCase().includes('book') || guestMessages.toLowerCase().includes('reserve')

      if (hasBookingIntent) {
        const newBooking: BookingData = {
          id: Date.now().toString(),
          guest_name: 'Guest from Voice Call',
          contact_info: 'Captured during call',
          room_type: 'To be confirmed',
          checkin_date: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          checkout_date: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
          special_requests: 'See transcript for details',
          inquiry_type: 'booking',
          conversation_summary: transcript.map((t) => `${t.role}: ${t.text}`).join('\n'),
          booking_date: new Date().toISOString(),
          status: 'pending',
          transcript: transcript,
        }
        setBookings((prev) => [newBooking, ...prev])
      }
    }
  }

  const toggleMute = () => {
    setIsMuted(!isMuted)
  }

  const filteredBookings = bookings.filter((booking) => {
    const matchesSearch =
      booking.guest_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      booking.contact_info.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesStatus = statusFilter === 'all' || booking.status === statusFilter
    const matchesRoomType = roomTypeFilter === 'all' || booking.room_type.toLowerCase().includes(roomTypeFilter)

    return matchesSearch && matchesStatus && matchesRoomType
  })

  const todayBookingsCount = bookings.filter((b) => {
    const bookingDate = new Date(b.booking_date)
    const today = new Date()
    return bookingDate.toDateString() === today.toDateString()
  }).length

  const upcomingCheckInsCount = bookings.filter((b) => {
    const checkinDate = new Date(b.checkin_date)
    const today = new Date()
    const tomorrow = new Date(today)
    tomorrow.setDate(tomorrow.getDate() + 1)
    return checkinDate >= today && checkinDate <= tomorrow
  }).length

  const exportBookings = () => {
    const csv = [
      ['Guest Name', 'Contact', 'Room Type', 'Check-in', 'Check-out', 'Special Requests', 'Status', 'Booking Date'].join(','),
      ...filteredBookings.map((b) =>
        [
          b.guest_name,
          b.contact_info,
          b.room_type,
          formatDate(b.checkin_date),
          formatDate(b.checkout_date),
          b.special_requests,
          b.status,
          formatDate(b.booking_date),
        ].join(',')
      ),
    ].join('\n')

    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `hotel-bookings-${new Date().toISOString().split('T')[0]}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const currentDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  return (
    <div style={THEME_VARS} className="min-h-screen bg-background font-serif">
      <div className="container mx-auto p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-primary text-primary-foreground p-3 rounded-lg">
              <Hotel className="h-8 w-8" />
            </div>
            <div>
              <h1 className="text-3xl font-semibold tracking-wide text-foreground">Heritage Hotel</h1>
              <p className="text-sm text-muted-foreground leading-relaxed">{currentDate}</p>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-accent animate-pulse" />
                <span className="text-sm font-medium text-foreground tracking-wide">AI Receptionist Active</span>
              </div>
            </div>

            <div className="flex items-center gap-3 bg-card p-3 rounded-lg border border-border">
              <Label htmlFor="sample-toggle" className="text-sm font-medium tracking-wide">Sample Data</Label>
              <Switch id="sample-toggle" checked={sampleData} onCheckedChange={setSampleData} />
            </div>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="bg-card border-border shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground tracking-wide flex items-center gap-2">
                <Calendar className="h-4 w-4 text-chart-1" />
                Today's Bookings
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-semibold text-foreground">{todayBookingsCount}</div>
              <p className="text-xs text-muted-foreground mt-1 leading-relaxed">New reservations today</p>
            </CardContent>
          </Card>

          <Card className="bg-card border-border shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground tracking-wide flex items-center gap-2">
                <Users className="h-4 w-4 text-chart-2" />
                Upcoming Check-ins
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-semibold text-foreground">{upcomingCheckInsCount}</div>
              <p className="text-xs text-muted-foreground mt-1 leading-relaxed">Next 24 hours</p>
            </CardContent>
          </Card>

          <Card className="bg-card border-border shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground tracking-wide flex items-center gap-2">
                <Phone className="h-4 w-4 text-chart-3" />
                Total Calls
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-semibold text-foreground">{bookings.length}</div>
              <p className="text-xs text-muted-foreground mt-1 leading-relaxed">Handled by AI</p>
            </CardContent>
          </Card>
        </div>

        {/* Main Content */}
        <Tabs defaultValue="dashboard" className="space-y-6">
          <TabsList className="bg-secondary border border-border">
            <TabsTrigger value="dashboard" className="tracking-wide">Dashboard</TabsTrigger>
            <TabsTrigger value="knowledge-base" className="tracking-wide flex items-center gap-2">
              <Database className="h-4 w-4" />
              Knowledge Base
            </TabsTrigger>
          </TabsList>

          <TabsContent value="dashboard" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Voice Interaction Section */}
              <div className="lg:col-span-2 space-y-6">
                <Card className="bg-card border-border shadow-xl">
                  <CardHeader>
                    <CardTitle className="tracking-wide flex items-center gap-2">
                      <Phone className="h-5 w-5 text-primary" />
                      Voice AI Receptionist
                    </CardTitle>
                    <CardDescription className="leading-relaxed">
                      Start a voice conversation to test the AI receptionist
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-center gap-4">
                      {!isCallActive && !isConnecting && (
                        <Button onClick={startVoiceCall} size="lg" className="bg-primary hover:bg-primary/90 text-primary-foreground font-medium tracking-wide shadow-lg">
                          <Phone className="h-5 w-5 mr-2" />
                          Start Voice Call
                        </Button>
                      )}

                      {isConnecting && (
                        <div className="flex items-center gap-3 text-muted-foreground">
                          <div className="animate-spin h-5 w-5 border-2 border-primary border-t-transparent rounded-full" />
                          <span className="tracking-wide">Connecting...</span>
                        </div>
                      )}

                      {isCallActive && (
                        <div className="flex items-center gap-3">
                          <Button onClick={toggleMute} variant="outline" size="lg" className="border-border tracking-wide">
                            {isMuted ? <MicOff className="h-5 w-5 mr-2" /> : <Mic className="h-5 w-5 mr-2" />}
                            {isMuted ? 'Unmute' : 'Mute'}
                          </Button>
                          <Button onClick={endVoiceCall} variant="destructive" size="lg" className="tracking-wide shadow-lg">
                            <PhoneOff className="h-5 w-5 mr-2" />
                            End Call
                          </Button>
                        </div>
                      )}
                    </div>

                    <div className="bg-secondary/50 p-4 rounded-lg border border-border">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium text-foreground tracking-wide">
                          {isCallActive ? 'Call Active' : isConnecting ? 'Connecting...' : 'Idle'}
                        </span>
                        {isCallActive && (
                          <Badge variant="outline" className="bg-accent/10 text-accent border-accent">
                            <Activity className="h-3 w-3 mr-1 animate-pulse" />
                            Live
                          </Badge>
                        )}
                      </div>
                      <AudioVisualizer isActive={isCallActive && audioLevel > 5} />
                    </div>

                    {transcript.length > 0 && (
                      <div className="space-y-2">
                        <Label className="text-sm font-medium tracking-wide">Live Transcript</Label>
                        <ScrollArea className="h-64 bg-background border border-border rounded-lg p-4">
                          <div className="space-y-3">
                            {transcript.map((msg, idx) => (
                              <div key={idx} className={`flex ${msg.role === 'ai' ? 'justify-start' : 'justify-end'}`}>
                                <div className={`max-w-[80%] p-3 rounded-lg ${msg.role === 'ai' ? 'bg-primary/10 text-foreground' : 'bg-accent/20 text-foreground'}`}>
                                  <div className="text-xs text-muted-foreground mb-1 tracking-wide">
                                    {msg.role === 'ai' ? 'AI Receptionist' : 'Guest'} • {formatTime(msg.timestamp)}
                                  </div>
                                  <div className="text-sm leading-relaxed">{msg.text}</div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </ScrollArea>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Bookings Table */}
                <Card className="bg-card border-border shadow-xl">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle className="tracking-wide flex items-center gap-2">
                          <FileText className="h-5 w-5 text-primary" />
                          Bookings
                        </CardTitle>
                        <CardDescription className="leading-relaxed">All reservations captured by AI</CardDescription>
                      </div>
                      <Button onClick={exportBookings} variant="outline" className="border-border tracking-wide" disabled={filteredBookings.length === 0}>
                        <Download className="h-4 w-4 mr-2" />
                        Export CSV
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {/* Search and Filters */}
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                      <div className="md:col-span-2 relative">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          placeholder="Search by guest name or contact..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="pl-10 bg-background border-input tracking-wide"
                        />
                      </div>

                      <div>
                        <select
                          value={statusFilter}
                          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                          className="w-full h-10 px-3 rounded-md border border-input bg-background text-foreground text-sm tracking-wide"
                        >
                          <option value="all">All Status</option>
                          <option value="confirmed">Confirmed</option>
                          <option value="pending">Pending</option>
                        </select>
                      </div>

                      <div>
                        <select
                          value={roomTypeFilter}
                          onChange={(e) => setRoomTypeFilter(e.target.value as typeof roomTypeFilter)}
                          className="w-full h-10 px-3 rounded-md border border-input bg-background text-foreground text-sm tracking-wide"
                        >
                          <option value="all">All Rooms</option>
                          <option value="deluxe">Deluxe</option>
                          <option value="suite">Suite</option>
                          <option value="standard">Standard</option>
                        </select>
                      </div>
                    </div>

                    {/* Table */}
                    {filteredBookings.length === 0 ? (
                      <div className="text-center py-12 text-muted-foreground">
                        <FileText className="h-12 w-12 mx-auto mb-3 opacity-30" />
                        <p className="tracking-wide">No bookings found</p>
                        <p className="text-sm mt-1 leading-relaxed">Start a voice call or enable sample data to see bookings</p>
                      </div>
                    ) : (
                      <ScrollArea className="h-96">
                        <Table>
                          <TableHeader>
                            <TableRow className="border-border hover:bg-muted/50">
                              <TableHead className="font-semibold tracking-wide">Guest Name</TableHead>
                              <TableHead className="font-semibold tracking-wide">Contact</TableHead>
                              <TableHead className="font-semibold tracking-wide">Room Type</TableHead>
                              <TableHead className="font-semibold tracking-wide">Check-in</TableHead>
                              <TableHead className="font-semibold tracking-wide">Check-out</TableHead>
                              <TableHead className="font-semibold tracking-wide">Status</TableHead>
                              <TableHead className="font-semibold tracking-wide">Booking Date</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {filteredBookings.map((booking) => (
                              <TableRow
                                key={booking.id}
                                className="cursor-pointer hover:bg-muted/50 border-border transition-colors"
                                onClick={() => setSelectedBooking(booking)}
                              >
                                <TableCell className="font-medium tracking-wide">{booking.guest_name}</TableCell>
                                <TableCell className="text-sm text-muted-foreground tracking-wide">{booking.contact_info}</TableCell>
                                <TableCell className="tracking-wide">{booking.room_type}</TableCell>
                                <TableCell className="tracking-wide">{formatDate(booking.checkin_date)}</TableCell>
                                <TableCell className="tracking-wide">{formatDate(booking.checkout_date)}</TableCell>
                                <TableCell>
                                  <Badge variant={booking.status === 'confirmed' ? 'default' : 'secondary'} className={booking.status === 'confirmed' ? 'bg-accent text-accent-foreground' : 'bg-muted text-muted-foreground'}>
                                    {booking.status === 'confirmed' ? (
                                      <CheckCircle className="h-3 w-3 mr-1" />
                                    ) : (
                                      <Clock className="h-3 w-3 mr-1" />
                                    )}
                                    {booking.status}
                                  </Badge>
                                </TableCell>
                                <TableCell className="tracking-wide">{formatDate(booking.booking_date)}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </ScrollArea>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Call Activity Panel */}
              <div className="space-y-6">
                <Card className="bg-card border-border shadow-xl">
                  <CardHeader>
                    <CardTitle className="tracking-wide text-base">Call Activity</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between p-3 bg-secondary/50 rounded-lg border border-border">
                        <span className="text-sm font-medium tracking-wide">Recent Calls</span>
                        <span className="text-2xl font-semibold text-foreground">{bookings.length}</span>
                      </div>

                      <div className="flex items-center justify-between p-3 bg-accent/10 rounded-lg border border-accent/30">
                        <span className="text-sm font-medium tracking-wide">Bookings</span>
                        <span className="text-2xl font-semibold text-foreground">
                          {bookings.filter((b) => b.inquiry_type === 'booking').length}
                        </span>
                      </div>

                      <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg border border-border">
                        <span className="text-sm font-medium tracking-wide">Inquiries</span>
                        <span className="text-2xl font-semibold text-foreground">
                          {bookings.filter((b) => b.inquiry_type === 'inquiry').length}
                        </span>
                      </div>
                    </div>

                    <Separator className="bg-border" />

                    <div>
                      <h4 className="text-sm font-semibold mb-3 tracking-wide">Recent Activity</h4>
                      <ScrollArea className="h-64">
                        <div className="space-y-3">
                          {bookings.slice(0, 10).map((booking) => (
                            <div key={booking.id} className="p-3 bg-background border border-border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer" onClick={() => setSelectedBooking(booking)}>
                              <div className="flex items-start justify-between mb-1">
                                <span className="font-medium text-sm tracking-wide">{booking.guest_name}</span>
                                <Badge variant="outline" className="text-xs">
                                  {booking.inquiry_type}
                                </Badge>
                              </div>
                              <p className="text-xs text-muted-foreground leading-relaxed">{booking.room_type}</p>
                              <p className="text-xs text-muted-foreground mt-1 tracking-wide">{formatDate(booking.booking_date)}</p>
                            </div>
                          ))}
                        </div>
                      </ScrollArea>
                    </div>
                  </CardContent>
                </Card>

                {/* Agent Info */}
                <Card className="bg-card border-border shadow-xl">
                  <CardHeader>
                    <CardTitle className="tracking-wide text-base">AI Agent Status</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      <div className="flex items-center gap-3 p-3 bg-primary/10 rounded-lg border border-primary/30">
                        <div className="h-2 w-2 rounded-full bg-accent animate-pulse" />
                        <div className="flex-1">
                          <p className="text-sm font-medium tracking-wide">Voice Receptionist</p>
                          <p className="text-xs text-muted-foreground tracking-wide">ID: {VOICE_AGENT_ID.slice(0, 12)}...</p>
                        </div>
                        <Badge variant="outline" className="bg-accent/10 text-accent border-accent text-xs">Active</Badge>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="knowledge-base" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Document Upload */}
              <Card className="bg-card border-border shadow-xl">
                <CardHeader>
                  <CardTitle className="tracking-wide flex items-center gap-2">
                    <Upload className="h-5 w-5 text-primary" />
                    Upload Documents
                  </CardTitle>
                  <CardDescription className="leading-relaxed">
                    Upload PDF, DOCX, or TXT files to train the AI receptionist
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="border-2 border-dashed border-border rounded-lg p-8 text-center bg-background hover:bg-muted/30 transition-colors">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.docx,.txt"
                      onChange={handleFileUpload}
                      className="hidden"
                      id="file-upload"
                      disabled={uploadingDoc}
                    />
                    <label htmlFor="file-upload" className="cursor-pointer">
                      <Upload className="h-12 w-12 mx-auto mb-3 text-muted-foreground" />
                      <p className="text-sm font-medium tracking-wide mb-1">
                        {uploadingDoc ? 'Uploading...' : 'Click to upload or drag and drop'}
                      </p>
                      <p className="text-xs text-muted-foreground leading-relaxed">PDF, DOCX, or TXT files</p>
                    </label>
                  </div>

                  <div>
                    <Label className="text-sm font-medium tracking-wide mb-2 block">Uploaded Documents</Label>
                    <ScrollArea className="h-64 bg-background border border-border rounded-lg p-4">
                      {kbLoading ? (
                        <div className="text-center py-8 text-muted-foreground">
                          <div className="animate-spin h-6 w-6 border-2 border-primary border-t-transparent rounded-full mx-auto mb-2" />
                          <p className="text-sm tracking-wide">Loading documents...</p>
                        </div>
                      ) : documents.length === 0 ? (
                        <div className="text-center py-8 text-muted-foreground">
                          <FileText className="h-8 w-8 mx-auto mb-2 opacity-30" />
                          <p className="text-sm tracking-wide">No documents uploaded</p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {documents.map((doc) => (
                            <div key={doc.id ?? doc.fileName} className="flex items-center justify-between p-3 bg-card border border-border rounded-lg hover:bg-muted/50 transition-colors">
                              <div className="flex items-center gap-3 flex-1">
                                <FileText className="h-4 w-4 text-primary" />
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-medium tracking-wide truncate">{doc.fileName}</p>
                                  <p className="text-xs text-muted-foreground tracking-wide">{doc.fileType?.toUpperCase()}</p>
                                </div>
                              </div>
                              <Button
                                onClick={() => handleDeleteDocument(doc.fileName)}
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:text-destructive hover:bg-destructive/10"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </ScrollArea>
                  </div>
                </CardContent>
              </Card>

              {/* Hotel Details Form */}
              <Card className="bg-card border-border shadow-xl">
                <CardHeader>
                  <CardTitle className="tracking-wide">Hotel Information</CardTitle>
                  <CardDescription className="leading-relaxed">
                    Update hotel details for the AI to reference
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="rooms" className="tracking-wide">Room Types</Label>
                    <Input
                      id="rooms"
                      value={hotelDetails.rooms}
                      onChange={(e) => setHotelDetails((prev) => ({ ...prev, rooms: e.target.value }))}
                      placeholder="Deluxe, Suite, Standard..."
                      className="bg-background border-input tracking-wide"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="rates" className="tracking-wide">Room Rates</Label>
                    <Input
                      id="rates"
                      value={hotelDetails.rates}
                      onChange={(e) => setHotelDetails((prev) => ({ ...prev, rates: e.target.value }))}
                      placeholder="Deluxe: $299/night..."
                      className="bg-background border-input tracking-wide"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="amenities" className="tracking-wide">Amenities</Label>
                    <Textarea
                      id="amenities"
                      value={hotelDetails.amenities}
                      onChange={(e) => setHotelDetails((prev) => ({ ...prev, amenities: e.target.value }))}
                      placeholder="Spa, Pool, Gym, Restaurant..."
                      className="bg-background border-input tracking-wide resize-none"
                      rows={3}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="policies" className="tracking-wide">Policies</Label>
                    <Textarea
                      id="policies"
                      value={hotelDetails.policies}
                      onChange={(e) => setHotelDetails((prev) => ({ ...prev, policies: e.target.value }))}
                      placeholder="Check-in: 3PM, Cancellation: 24hrs..."
                      className="bg-background border-input tracking-wide resize-none"
                      rows={3}
                    />
                  </div>

                  <Button onClick={handleSaveHotelDetails} className="w-full bg-primary hover:bg-primary/90 text-primary-foreground tracking-wide shadow-lg" disabled={uploadingDoc}>
                    {uploadingDoc ? 'Saving...' : 'Save Hotel Details'}
                  </Button>
                </CardContent>
              </Card>

              {/* FAQ Section */}
              <Card className="bg-card border-border shadow-xl lg:col-span-2">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="tracking-wide">Frequently Asked Questions</CardTitle>
                      <CardDescription className="leading-relaxed">
                        Manage common questions and answers
                      </CardDescription>
                    </div>
                    <Button
                      onClick={() => setFaqs((prev) => [...prev, { question: '', answer: '' }])}
                      variant="outline"
                      className="border-border tracking-wide"
                    >
                      <Plus className="h-4 w-4 mr-2" />
                      Add FAQ
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <ScrollArea className="h-96">
                    <div className="space-y-4 pr-4">
                      {faqs.length === 0 ? (
                        <div className="text-center py-12 text-muted-foreground">
                          <AlertCircle className="h-12 w-12 mx-auto mb-3 opacity-30" />
                          <p className="tracking-wide">No FAQs added yet</p>
                          <p className="text-sm mt-1 leading-relaxed">Click "Add FAQ" to create your first question</p>
                        </div>
                      ) : (
                        faqs.map((faq, index) => (
                          <div key={index} className="p-4 bg-background border border-border rounded-lg space-y-3">
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex-1 space-y-3">
                                <div>
                                  <Label className="text-xs tracking-wide">Question {index + 1}</Label>
                                  <Input
                                    value={faq.question}
                                    onChange={(e) => {
                                      const newFaqs = [...faqs]
                                      newFaqs[index].question = e.target.value
                                      setFaqs(newFaqs)
                                    }}
                                    placeholder="Enter question..."
                                    className="mt-1 bg-card border-input tracking-wide"
                                  />
                                </div>
                                <div>
                                  <Label className="text-xs tracking-wide">Answer {index + 1}</Label>
                                  <Textarea
                                    value={faq.answer}
                                    onChange={(e) => {
                                      const newFaqs = [...faqs]
                                      newFaqs[index].answer = e.target.value
                                      setFaqs(newFaqs)
                                    }}
                                    placeholder="Enter answer..."
                                    className="mt-1 bg-card border-input tracking-wide resize-none"
                                    rows={3}
                                  />
                                </div>
                              </div>
                              <Button
                                onClick={() => setFaqs((prev) => prev.filter((_, i) => i !== index))}
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:text-destructive hover:bg-destructive/10"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </ScrollArea>

                  {faqs.length > 0 && (
                    <Button onClick={handleSaveFAQs} className="w-full bg-primary hover:bg-primary/90 text-primary-foreground tracking-wide shadow-lg" disabled={uploadingDoc}>
                      {uploadingDoc ? 'Saving...' : 'Save FAQs to Knowledge Base'}
                    </Button>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>

        {/* Booking Detail Modal */}
        {selectedBooking && (
          <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-6" onClick={() => setSelectedBooking(null)}>
            <Card className="bg-card border-border shadow-2xl max-w-2xl w-full" onClick={(e) => e.stopPropagation()}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="tracking-wide">Booking Details</CardTitle>
                  <Button onClick={() => setSelectedBooking(null)} variant="ghost" size="sm">✕</Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs text-muted-foreground tracking-wide">Guest Name</Label>
                    <p className="text-sm font-medium tracking-wide">{selectedBooking.guest_name}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground tracking-wide">Contact</Label>
                    <p className="text-sm font-medium tracking-wide">{selectedBooking.contact_info}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground tracking-wide">Room Type</Label>
                    <p className="text-sm font-medium tracking-wide">{selectedBooking.room_type}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground tracking-wide">Status</Label>
                    <Badge variant={selectedBooking.status === 'confirmed' ? 'default' : 'secondary'} className="mt-1">
                      {selectedBooking.status}
                    </Badge>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground tracking-wide">Check-in</Label>
                    <p className="text-sm font-medium tracking-wide">{formatDate(selectedBooking.checkin_date)}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground tracking-wide">Check-out</Label>
                    <p className="text-sm font-medium tracking-wide">{formatDate(selectedBooking.checkout_date)}</p>
                  </div>
                </div>

                <Separator className="bg-border" />

                <div>
                  <Label className="text-xs text-muted-foreground tracking-wide">Special Requests</Label>
                  <p className="text-sm mt-1 leading-relaxed">{selectedBooking.special_requests}</p>
                </div>

                <div>
                  <Label className="text-xs text-muted-foreground tracking-wide">Conversation Summary</Label>
                  <p className="text-sm mt-1 leading-relaxed">{selectedBooking.conversation_summary}</p>
                </div>

                {Array.isArray(selectedBooking.transcript) && selectedBooking.transcript.length > 0 && (
                  <div>
                    <Label className="text-xs text-muted-foreground tracking-wide mb-2 block">Full Transcript</Label>
                    <ScrollArea className="h-64 bg-background border border-border rounded-lg p-4">
                      <div className="space-y-3">
                        {selectedBooking.transcript.map((msg, idx) => (
                          <div key={idx} className={`flex ${msg.role === 'ai' ? 'justify-start' : 'justify-end'}`}>
                            <div className={`max-w-[80%] p-3 rounded-lg ${msg.role === 'ai' ? 'bg-primary/10 text-foreground' : 'bg-accent/20 text-foreground'}`}>
                              <div className="text-xs text-muted-foreground mb-1 tracking-wide">
                                {msg.role === 'ai' ? 'AI' : 'Guest'} • {formatTime(msg.timestamp)}
                              </div>
                              <div className="text-sm leading-relaxed">{msg.text}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  )
}
