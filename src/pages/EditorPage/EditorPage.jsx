import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useProjectStore, useUIStore } from '../../store';
import EditableSlide from '../../components/slides/EditableSlide';
import SlideRenderer from '../../components/slides/SlideRenderer';
import { projectService } from '../../services/documentService';
import { exportSlidesToPptx } from '../../services/pptxExportService';
import {
  ChevronLeft, ChevronRight, Download, ArrowLeft,
  LayoutTemplate, Check, Loader2, Maximize2, Minimize2,
  Info, Palette, Save, Sparkles, X
} from 'lucide-react';
import './EditorPage.css';

// Template definitions (tạm thời hardcoded)
const TEMPLATES = [
  { 
    id: 'soft-blue', 
    name: 'Soft Blue', 
    colors: { primary: '#0f4c81' }, 
    preview: '#ffffff', 
    isLight: true,
    isDefault: true 
  },
  { 
    id: 'royal-purple', 
    name: 'Royal Purple', 
    colors: { primary: '#9948FF' }, 
    preview: 'linear-gradient(135deg,#0b0518,#1a0f30)', 
    isLight: false 
  },
  { 
    id: 'clean-white', 
    name: 'Clean White', 
    colors: { primary: '#4f46e5' }, 
    preview: '#ffffff', 
    isLight: true
  },
  { 
    id: 'modern-dark', 
    name: 'Modern Dark', 
    colors: { primary: '#6c63ff' }, 
    preview: 'linear-gradient(135deg,#0d0d1a,#1c1c3a)', 
    isLight: false 
  },
  { 
    id: 'playful-yellow', 
    name: 'Playful Yellow', 
    colors: { primary: '#f59e0b' }, 
    preview: 'linear-gradient(135deg,#fffbeb,#fef9e7)', 
    isLight: true 
  },
  { 
    id: 'gradient-border', 
    name: 'Gradient Border', 
    colors: { primary: '#6c63ff' }, 
    preview: '#f8fafc', 
    isLight: true 
  },
  { 
    id: 'blue-planet', 
    name: 'Blue Planet', 
    colors: { primary: '#00f2fe' }, 
    preview: 'linear-gradient(145deg,#02001a,#04022a,#0b0754)', 
    isLight: false 
  },
  { 
    id: 'nature-green', 
    name: 'Nature Green', 
    colors: { primary: '#27ae60' }, 
    preview: 'linear-gradient(135deg,#0a2318,#0f3426)', 
    isLight: false 
  },
  { 
    id: 'tech-purple', 
    name: 'Tech Purple', 
    colors: { primary: '#e056fd' }, 
    preview: 'linear-gradient(135deg,#0a0015,#160026)', 
    isLight: false 
  },
];

export default function EditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { projects, updateProject } = useProjectStore();
  const { addToast } = useUIStore();

  // ── State ──
  const [activeIdx, setActiveIdx] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [rightTab, setRightTab] = useState('ai');
  const [slides, setSlides] = useState([]);
  const [revisionPrompt, setRevisionPrompt] = useState('');
  const [revisionScope, setRevisionScope] = useState('slide'); // 'slide' or 'deck'
  const [revising, setRevising] = useState(false);
  const [revisionProgress, setRevisionProgress] = useState(0);
  const [revisionStatus, setRevisionStatus] = useState('');
  const [exportsList, setExportsList] = useState([]);
  const [loadingExports, setLoadingExports] = useState(false);
  const [loadingSlides, setLoadingSlides] = useState(true);
  const slideRef = useRef(null);

  // ── Effects ──
  useEffect(() => {
    const project = projects.find((p) => p.id === id);
    if (!project) {
      navigate('/dashboard');
      return;
    }

    const fetchSlides = async () => {
      setLoadingSlides(true);
      try {
        const pages = await projectService.getSlidePages(id);
        if (pages && pages.length > 0) {
          const formattedSlides = pages.map(page => {
            let contentData = {};
            try {
              if (page.content_json) {
                contentData = typeof page.content_json === 'string' ? JSON.parse(page.content_json) : page.content_json;
              }
            } catch (e) {
              console.error('Lỗi parse content_json:', e);
            }

            // Xử lý an toàn cho trường bullets từ API của BE (có thể là mảng hoặc chuỗi JSON)
            let bulletsList = [];
            if (page.bullets) {
              if (Array.isArray(page.bullets)) {
                bulletsList = page.bullets;
              } else if (typeof page.bullets === 'string') {
                try {
                  const parsed = JSON.parse(page.bullets);
                  if (Array.isArray(parsed)) {
                    bulletsList = parsed;
                  } else {
                    bulletsList = page.bullets.split('\n').filter(line => line.trim());
                  }
                } catch (e) {
                  bulletsList = page.bullets.split('\n').filter(line => line.trim());
                }
              }
            } else if (contentData.bullets && Array.isArray(contentData.bullets)) {
              bulletsList = contentData.bullets;
            } else if (page.content) {
              bulletsList = page.content.split('\n').filter(line => line.trim());
            }

            // Ánh xạ layout từ BE sang các loại layout hợp lệ ở FE
            let type = 'content';
            if (page.layout) {
              const l = page.layout.toLowerCase();
              if (l === 'title') type = 'title';
              else if (l === 'text_only' || l === 'content') type = 'content';
              else if (l === 'text_image' || l === 'image_text' || l === 'imagetext') type = 'imageText';
              else if (l === 'twocolumn' || l === 'two_column') type = 'twoColumn';
              else if (l === 'quote') type = 'quote';
              else if (l === 'thankyou' || l === 'thank_you') type = 'thankyou';
              else if (l === 'text_chart') type = 'content'; // chart tạm thời map sang content
            } else {
              type = page.pageIndex === 0 ? 'title' : 'content';
            }

            // Dự phòng cho các trường đặc thù của Quote, ImageText và TwoColumn
            const joinedText = bulletsList.join('\n');
            const quoteVal = (type === 'quote' && bulletsList.length > 0) ? bulletsList[0] : '';
            const authorVal = (type === 'quote' && bulletsList.length > 1) ? bulletsList[1] : 'Expert';

            return {
              id: page.id,
              type: type,
              title: page.title || '',
              bullets: bulletsList,
              subtitle: page.subtitle || contentData.subtitle || '',
              left: contentData.left || (type === 'twoColumn' ? { heading: 'Cơ hội & Lợi ích', points: bulletsList.slice(0, Math.ceil(bulletsList.length / 2)) } : null),
              right: contentData.right || (type === 'twoColumn' ? { heading: 'Thách thức & Rủi ro', points: bulletsList.slice(Math.ceil(bulletsList.length / 2)) } : null),
              imageEmoji: contentData.imageEmoji || '✨',
              text: page.content || contentData.text || joinedText || '',
              quote: page.quote || quoteVal || '',
              author: page.author || authorVal || '',
              role: page.role || 'Chuyên gia',
              imagePrompt: page.imagePrompt || '',
              imageUrl: page.imageUrl || '',
              pageIndex: page.pageIndex,
              chart: page.chart || null,
              table: page.table || null,
              notes: page.notes || page.script || '',
              primaryVisual: page.primaryVisual || '',
              likelyMultiPptxSlides: page.likelyMultiPptxSlides || false
            };
          });
          setSlides(formattedSlides);
          if (project.status !== 1) {
            updateProject(id, { ...project, status: 1 });
          }
        } else {
          setSlides([]);
        }
      } catch (err) {
        console.error('Không thể tải slides từ API:', err);
        setSlides([]);
      } finally {
        setLoadingSlides(false);
      }
    };

    fetchSlides();
  }, [id, projects, navigate]);

  useEffect(() => {
    const project = projects.find((p) => p.id === id);
    if (project && (project.status === 1 || project.status === 3 || project.status === 'completed' || project.status === 'DONE')) {
      const fetchExports = async () => {
        setLoadingExports(true);
        try {
          const list = await projectService.getExports(id);
          setExportsList(list || []);
        } catch (err) {
          console.error('Không thể tải danh sách file xuất bản:', err);
        } finally {
          setLoadingExports(false);
        }
      };
      fetchExports();
    }
  }, [id, projects]);

  // ── Handlers ──
  const handleSlideUpdate = useCallback((updatedSlide) => {
    setSlides(prev => {
      const newSlides = [...prev];
      newSlides[activeIdx] = updatedSlide;
      return newSlides;
    });
  }, [activeIdx]);

  const handleTemplateSwitch = (tmplId) => {
    const tmpl = TEMPLATES.find((t) => t.id === tmplId);
    if (!tmpl) return;
    updateProject(id, { templateId: tmplId });
    addToast(`Template đổi sang "${tmpl.name}" ✓`, 'success');
  };

  const handleTabClick = (tabId) => {
    if (rightTab === tabId) {
      setRightTab(null);
    } else {
      setRightTab(tabId);
    }
  };

  const handleCancelRevision = async () => {
    try {
      await projectService.cancel(id);
      addToast('Đã gửi yêu cầu hủy tác vụ', 'info');
    } catch (e) {
      addToast('Không thể hủy tác vụ: ' + e.message, 'error');
    }
  };

  const handleAIRevise = async (customPrompt) => {
    const promptToSend = customPrompt || revisionPrompt;
    if (!promptToSend || !promptToSend.trim()) {
      addToast('Vui lòng nhập yêu cầu chỉnh sửa', 'warning');
      return;
    }

    setRevising(true);
    setRevisionProgress(5);
    setRevisionStatus('Đang lưu slides hiện tại...');

    try {
      // 1. Sync slides first so manual changes are saved
      const mapFrontendLayoutToBackend = (type) => {
        if (type === 'title') return 'title';
        if (type === 'content') return 'text_only';
        if (type === 'imageText') return 'text_image';
        if (type === 'twoColumn') return 'two_column';
        if (type === 'quote') return 'quote';
        if (type === 'thankyou') return 'thankyou';
        return 'text_only';
      };

      const pageUpdates = slides.map(sl => ({
        id: sl.id,
        title: sl.title,
        bullets: sl.bullets,
        notes: sl.notes || '',
        imageUrl: sl.imageUrl || '',
        layout: mapFrontendLayoutToBackend(sl.type),
        chart: sl.chart || null,
        table: sl.table || null,
        primaryVisual: sl.primaryVisual || '',
        likelyMultiPptxSlides: sl.likelyMultiPptxSlides || false
      }));

      await projectService.syncSlidePages(id, pageUpdates);
      setRevisionProgress(15);
      setRevisionStatus('Đang gửi yêu cầu chỉnh sửa lên AI...');

      // 2. Trigger AI Revise
      const payload = {
        revisionPrompt: promptToSend.trim(),
        revisionScope: revisionScope,
        slideNumber: revisionScope === 'slide' ? activeIdx + 1 : null
      };

      const reviseRes = await projectService.revise(id, payload);
      setRevisionProgress(30);
      setRevisionStatus('AI đang tiếp nhận yêu cầu...');

      // 3. Poll progress
      let pollCount = 0;
      const pollInterval = setInterval(async () => {
        pollCount++;
        try {
          const progressRes = await projectService.getProgress(id);
          const prog = progressRes.progress || 0;
          const status = progressRes.aiStatus;

          setRevisionProgress(Math.min(95, 30 + Math.floor(prog * 0.65)));
          setRevisionStatus(progressRes.errorMessage || 'AI đang phân tích và dựng slide...');
          
          if (progressRes.result && progressRes.result.images) {
            const imgDone = progressRes.result.images.done || 0;
            const imgTotal = progressRes.result.images.total || 0;
            if (imgTotal > 0) {
              setRevisionStatus(`Đang sinh ảnh minh họa (${imgDone}/${imgTotal})...`);
            }
          }

          const isDone = (status === 'completed' || prog >= 100) && progressRes.projectStatus === 1;
          if (isDone) {
            clearInterval(pollInterval);
            setRevisionProgress(100);
            setRevisionStatus('Đang nạp slide mới...');
            
            // Fetch pages again
            const pages = await projectService.getSlidePages(id);
            if (pages && pages.length > 0) {
              const formattedSlides = pages.map(page => {
                let contentData = {};
                try {
                  if (page.content_json) {
                    contentData = typeof page.content_json === 'string' ? JSON.parse(page.content_json) : page.content_json;
                  }
                } catch (e) {
                  console.error('Lỗi parse content_json:', e);
                }

                let bulletsList = [];
                if (page.bullets) {
                  if (Array.isArray(page.bullets)) {
                    bulletsList = page.bullets;
                  } else if (typeof page.bullets === 'string') {
                    try {
                      const parsed = JSON.parse(page.bullets);
                      if (Array.isArray(parsed)) {
                        bulletsList = parsed;
                      } else {
                        bulletsList = page.bullets.split('\n').filter(line => line.trim());
                      }
                    } catch (e) {
                      bulletsList = page.bullets.split('\n').filter(line => line.trim());
                    }
                  }
                } else if (contentData.bullets && Array.isArray(contentData.bullets)) {
                  bulletsList = contentData.bullets;
                } else if (page.content) {
                  bulletsList = page.content.split('\n').filter(line => line.trim());
                }

                let type = 'content';
                if (page.layout) {
                  const l = page.layout.toLowerCase();
                  if (l === 'title') type = 'title';
                  else if (l === 'text_only' || l === 'content') type = 'content';
                  else if (l === 'text_image' || l === 'image_text' || l === 'imagetext') type = 'imageText';
                  else if (l === 'twocolumn' || l === 'two_column') type = 'twoColumn';
                  else if (l === 'quote') type = 'quote';
                  else if (l === 'thankyou' || l === 'thank_you') type = 'thankyou';
                  else if (l === 'text_chart') type = 'content';
                } else {
                  type = page.pageIndex === 0 ? 'title' : 'content';
                }

                const joinedText = bulletsList.join('\n');
                const quoteVal = (type === 'quote' && bulletsList.length > 0) ? bulletsList[0] : '';
                const authorVal = (type === 'quote' && bulletsList.length > 1) ? bulletsList[1] : 'Expert';

                return {
                  id: page.id,
                  type: type,
                  title: page.title || '',
                  bullets: bulletsList,
                  subtitle: page.subtitle || contentData.subtitle || '',
                  left: contentData.left || (type === 'twoColumn' ? { heading: 'Cơ hội & Lợi ích', points: bulletsList.slice(0, Math.ceil(bulletsList.length / 2)) } : null),
                  right: contentData.right || (type === 'twoColumn' ? { heading: 'Thách thức & Rủi ro', points: bulletsList.slice(Math.ceil(bulletsList.length / 2)) } : null),
                  imageEmoji: contentData.imageEmoji || '✨',
                  text: page.content || contentData.text || joinedText || '',
                  quote: page.quote || quoteVal || '',
                  author: page.author || authorVal || '',
                  role: page.role || 'Chuyên gia',
                  imagePrompt: page.imagePrompt || '',
                  imageUrl: page.imageUrl || '',
                  pageIndex: page.pageIndex,
                  chart: page.chart || null,
                  table: page.table || null,
                  notes: page.notes || page.script || '',
                  primaryVisual: page.primaryVisual || '',
                  likelyMultiPptxSlides: page.likelyMultiPptxSlides || false
                };
              });

              setSlides(formattedSlides);
              
              if (activeIdx >= formattedSlides.length) {
                setActiveIdx(Math.max(0, formattedSlides.length - 1));
              }
            }

            addToast('🎉 Chỉnh sửa slide thành công!', 'success');
            setRevising(false);
            setRevisionPrompt('');
          } else if (status === 'failed' || pollCount > 120) {
            clearInterval(pollInterval);
            addToast(progressRes.errorMessage || 'Lỗi khi AI thực hiện chỉnh sửa', 'error');
            setRevising(false);
          }
        } catch (pollErr) {
          console.error('Error polling revision progress:', pollErr);
        }
      }, 3000);

    } catch (err) {
      console.error('AI Revise error:', err);
      addToast(err.message || 'Lỗi khi gửi yêu cầu chỉnh sửa slide', 'error');
      setRevising(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    addToast('Đang lưu thay đổi...', 'info');
    try {
      // Ánh xạ layout từ FE ngược lại các layout key ở BE
      const mapFrontendLayoutToBackend = (type) => {
        if (type === 'title') return 'title';
        if (type === 'content') return 'text_only';
        if (type === 'imageText') return 'text_image';
        if (type === 'twoColumn') return 'two_column';
        if (type === 'quote') return 'quote';
        if (type === 'thankyou') return 'thankyou';
        return 'text_only';
      };

      // Map slides ở FE sang dạng body SlidePageUpdateRequest ở BE khớp với DTO
      const pageUpdates = slides.map(sl => ({
        id: sl.id,
        title: sl.title,
        bullets: sl.bullets,
        notes: sl.notes || '',
        imageUrl: sl.imageUrl || '',
        layout: mapFrontendLayoutToBackend(sl.type),
        chart: sl.chart || null,
        table: sl.table || null,
        primaryVisual: sl.primaryVisual || '',
        likelyMultiPptxSlides: sl.likelyMultiPptxSlides || false
      }));
      await projectService.syncSlidePages(id, pageUpdates);
      addToast('✅ Lưu thay đổi thành công!', 'success');
    } catch (err) {
      addToast(err.message || 'Lỗi khi lưu slides lên máy chủ', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportPPTX = async () => {
    setExporting(true);
    addToast('Đang lưu slides trước khi xuất...', 'info');

    try {
      // 1. Sync slides to backend database first to make sure notes, titles, and layout are saved
      const mapFrontendLayoutToBackend = (type) => {
        if (type === 'title') return 'title';
        if (type === 'content') return 'text_only';
        if (type === 'imageText') return 'text_image';
        if (type === 'twoColumn') return 'two_column';
        if (type === 'quote') return 'quote';
        if (type === 'thankyou') return 'thankyou';
        return 'text_only';
      };

      const pageUpdates = slides.map(sl => ({
        id: sl.id,
        title: sl.title,
        bullets: sl.bullets,
        notes: sl.notes || '',
        imageUrl: sl.imageUrl || '',
        layout: mapFrontendLayoutToBackend(sl.type),
        chart: sl.chart || null,
        table: sl.table || null,
        primaryVisual: sl.primaryVisual || '',
        likelyMultiPptxSlides: sl.likelyMultiPptxSlides || false
      }));

      await projectService.syncSlidePages(id, pageUpdates);
      addToast('Đang tạo file PPTX trên trình duyệt...', 'info');

      const projectName = projects.find((p) => p.id === id)?.name || 'presentation';
      await exportSlidesToPptx({
        slides,
        theme: templateId,
        fileName: projectName,
      });

      addToast('✅ Xuất PPTX thành công!', 'success');
    } catch (e) {
      console.error('PPTX export error:', e);
      addToast('Lỗi khi xuất PPTX, vui lòng thử lại', 'error');
    } finally {
      setExporting(false);
    }
  };


  const getScale = () => {
    const available = Math.min(900, window.innerWidth - 540);
    return Math.min(1, available / 960);
  };

  // ── Render ──
  const project = projects.find((p) => p.id === id);
  if (!project) {
    return <div className="editor-loading"><div className="spinner" /></div>;
  }

  const { name: title, templateId = 'clean-white' } = project;
  const activeSlide = slides[activeIdx];
  const scale = getScale();

  const pptxExport = exportsList.find(exp => exp.exportType === 'PPTX' || exp.type === 'PPTX');
  const pptxUrl = pptxExport?.s3Url || pptxExport?.url || project.slideUrl || (project.status === 2 ? '#' : null);

  return (
    <div className={`editor2-page ${fullscreen ? 'fullscreen' : ''}`}>
      {/* ── TOPBAR ── */}
      <div className="editor2-topbar">
        <div className="e2-top-left">
          <button className="btn btn-ghost btn-sm" onClick={() => navigate('/dashboard')}>
            <ArrowLeft size={15} /> Dashboard
          </button>
          <div className="e2-breadcrumb">
            <span className="e2-pres-title">{title}</span>
            <span className="e2-badge">{slides.length} slides</span>
            <span className="e2-template-chip" style={{ color: TEMPLATES.find(t=>t.id===templateId)?.colors?.primary || '#666' }}>
              {TEMPLATES.find((t) => t.id === templateId)?.name || templateId}
            </span>
          </div>
        </div>
        <div className="e2-top-right">
          <button className="btn btn-ghost btn-sm" onClick={() => setFullscreen(!fullscreen)}>
            {fullscreen ? <><Minimize2 size={14}/> Thu nhỏ</> : <><Maximize2 size={14}/> Toàn màn hình</>}
          </button>
          <button className="btn btn-ghost btn-sm" onClick={handleSave} disabled={saving || slides.length === 0}>
            {saving ? <><Loader2 size={14} className="spin"/> Đang lưu...</> : <><Save size={14}/> Lưu thay đổi</>}
          </button>
          <button 
            id="export-pptx-btn" 
            className="btn btn-primary btn-sm flex items-center gap-1" 
            onClick={handleExportPPTX} 
            disabled={exporting || slides.length === 0} 
            style={{ background: '#27ae60', border: '1px solid #219653', color: 'white', height: 32 }}
          >
            {exporting ? <><Loader2 size={14} className="spin"/> Đang xuất...</> : <><Download size={14}/> Xuất PPTX</>}
          </button>
        </div>
      </div>

      <div className="editor2-body">
        {/* ── LEFT: Slide thumbnails ── */}
        <div className="editor2-thumbs">
          <div className="thumbs-header"><LayoutTemplate size={14}/> <span>Slides</span></div>
          <div className="thumbs-scroll">
            {slides.map((sl, i) => (
              <div key={i} className={`thumb2 ${i === activeIdx ? 'active' : ''}`} onClick={() => setActiveIdx(i)}>
                <span className="thumb2-num">{i + 1}</span>
                <div className="thumb2-preview">
                  <SlideRenderer slide={sl} theme={templateId} index={i} scale={0.15} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── CENTER: Editable slide ── */}
        <div className="editor2-center">
          <div className="e2-slide-nav">
            <button className="e2-nav-btn" onClick={() => setActiveIdx(Math.max(0, activeIdx - 1))} disabled={activeIdx === 0 || slides.length === 0}>
              <ChevronLeft size={20}/>
            </button>

            <div className="e2-stage">
              <div style={{ width: 960, height: 540, transform: `scale(${scale})`, transformOrigin: 'top left', flexShrink: 0 }}>
                <div ref={slideRef} style={{ width: 960, height: 540 }}>
                  {loadingSlides ? (
                    <div style={{
                      width: '100%',
                      height: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: 'linear-gradient(135deg,#0d0d1a,#1c1c3a)',
                      color: '#999',
                      fontSize: '18px',
                      fontWeight: 'bold',
                      flexDirection: 'column',
                      gap: '15px'
                    }}>
                      <div className="spinner" style={{ width: '40px', height: '40px', borderWidth: '3px' }} />
                      <span style={{ fontSize: '14px', color: '#888', fontWeight: '500' }}>Đang tải nội dung slide...</span>
                    </div>
                  ) : slides.length === 0 ? (
                    <div style={{
                      width: '100%',
                      height: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: 'linear-gradient(135deg,#0d0d1a,#1c1c3a)',
                      color: '#999',
                      fontSize: '18px',
                      fontWeight: 'bold',
                      flexDirection: 'column',
                      gap: '10px'
                    }}>
                      <span>📄 Chưa có slides</span>
                      <span style={{ fontSize: '14px', color: '#666' }}>Slides sẽ hiển thị khi hoàn tất tạo</span>
                    </div>
                  ) : (
                    <EditableSlide
                      slide={activeSlide}
                      theme={templateId}
                      slideIndex={activeIdx}
                      onUpdate={handleSlideUpdate}
                    />
                  )}
                </div>
              </div>

              {/* Slide indicator */}
              <div className="e2-slide-info" style={{ width: 960 * scale }}>
                <span className="e2-slide-counter">{activeIdx + 1} / {slides.length || 0}</span>
                <span className="e2-edit-hint">💡 Click vào văn bản để chỉnh sửa trực tiếp</span>
              </div>
            </div>

            <button className="e2-nav-btn" onClick={() => setActiveIdx(Math.min(slides.length - 1, activeIdx + 1))} disabled={activeIdx === slides.length - 1 || slides.length === 0}>
              <ChevronRight size={20}/>
            </button>
          </div>

          {/* Dot navigation */}
          <div className="e2-dots">
            {slides.map((_, i) => (
              <div key={i} className={`e2-dot ${i === activeIdx ? 'active' : ''}`} onClick={() => setActiveIdx(i)} />
            ))}
          </div>
        </div>

        {/* ── RIGHT: Collapsible Sidebar Panel & Vertical Tabbar ── */}
        <div className={`editor2-right ${rightTab ? 'expanded' : 'collapsed'}`}>
          {rightTab && (
            <div className="e2-right-panel-content">
              <div className="e2-panel-header">
                <h3>
                  {rightTab === 'ai' && 'AI Assistant'}
                  {rightTab === 'templates' && 'Templates'}
                  {rightTab === 'info' && 'Slide Info'}
                </h3>
                <button className="e2-panel-close-btn" onClick={() => setRightTab(null)}>
                  <X size={16} />
                </button>
              </div>

              <div className="e2-right-body">
                {rightTab === 'ai' && (
                  <div className="e2-ai-panel">
                    <div className="e2-ai-chat-header">
                      <div className="e2-ai-avatar">Charles</div>
                      <div className="e2-ai-greeting">
                        <h4>Hey, I'm Charles your AI Assistant</h4>
                        <p>Tôi có thể giúp bạn chỉnh sửa nội dung, hình ảnh, bảng biểu hoặc thêm/xóa slide bằng ngôn ngữ tự nhiên.</p>
                      </div>
                    </div>

                    <div className="e2-ai-scope-selector">
                      <label className="e2-scope-label">Phạm vi chỉnh sửa:</label>
                      <div className="e2-scope-options">
                        <button 
                          className={`e2-scope-btn ${revisionScope === 'slide' ? 'active' : ''}`}
                          onClick={() => setRevisionScope('slide')}
                        >
                          Slide {activeIdx + 1}
                        </button>
                        <button 
                          className={`e2-scope-btn ${revisionScope === 'deck' ? 'active' : ''}`}
                          onClick={() => setRevisionScope('deck')}
                        >
                          Toàn bộ slide
                        </button>
                      </div>
                    </div>

                    {revising ? (
                      <div className="e2-ai-loading-box">
                        <Loader2 size={24} className="spin" style={{ color: '#a89fff', marginBottom: 10 }} />
                        <span className="e2-ai-loading-status">{revisionStatus}</span>
                        <div className="e2-ai-progress-bar">
                          <div className="e2-ai-progress-fill" style={{ width: `${revisionProgress}%` }} />
                        </div>
                        <span className="e2-ai-progress-text">{revisionProgress}%</span>
                        <button className="btn btn-ghost btn-xs text-error mt-2" onClick={handleCancelRevision}>
                          Hủy tác vụ
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="e2-ai-suggestions">
                          <button className="e2-suggest-btn" onClick={() => handleAIRevise('Thêm một ảnh minh họa phù hợp cho slide này')}>
                            ✨ Add a suitable image
                          </button>
                          <button className="e2-suggest-btn" onClick={() => handleAIRevise('Rút gọn các ý văn bản trên slide này súc tích hơn')}>
                            🪄 Make the text more concise
                          </button>
                          <button className="e2-suggest-btn" onClick={() => handleAIRevise('Gợi ý một tiêu đề thu hút hơn cho slide này')}>
                            🪄 Suggest a more engaging title
                          </button>
                          <button className="e2-suggest-btn" onClick={() => handleAIRevise('Chuyển nội dung slide này thành bảng so sánh')}>
                            📊 Convert to comparison table
                          </button>
                        </div>

                        <div className="e2-ai-input-area">
                          <textarea
                            className="e2-ai-textarea"
                            placeholder="Nhập yêu cầu của bạn (ví dụ: 'Đổi tiêu đề thành...', 'Thêm slide mới...')"
                            value={revisionPrompt}
                            onChange={(e) => setRevisionPrompt(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleAIRevise();
                              }
                            }}
                          />
                          <div className="e2-ai-input-footer">
                            <span className="e2-ai-input-tip">Nhấn Enter để gửi</span>
                            <button className="e2-ai-send-btn" onClick={() => handleAIRevise()} disabled={!revisionPrompt.trim()}>
                              <ChevronRight size={16} />
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {rightTab === 'templates' && (
                  <div className="e2-template-panel">
                    <p className="e2-panel-hint">Chọn template để áp dụng ngay cho toàn bộ presentation</p>
                    <div className="e2-template-grid">
                      {TEMPLATES.map((tmpl) => (
                        <div
                          key={tmpl.id}
                          className={`e2-tmpl-card ${templateId === tmpl.id ? 'selected' : ''}`}
                          onClick={() => handleTemplateSwitch(tmpl.id)}
                        >
                          {templateId === tmpl.id && <div className="e2-tmpl-check"><Check size={11}/></div>}
                          <div className="e2-tmpl-thumb" style={{ background: tmpl.preview }}>
                            <div className="e2-tmpl-th-title" style={{ color: tmpl.isLight ? '#1a1a1a' : 'white' }}>
                              {tmpl.name}
                            </div>
                            <div className="e2-tmpl-th-bar" style={{ background: tmpl.colors.primary }} />
                          </div>
                          <div className="e2-tmpl-name">{tmpl.name}</div>
                          {tmpl.isDefault && <div className="e2-tmpl-default-tag">Mặc định</div>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {rightTab === 'info' && (
                  <div className="e2-info-panel">
                    <InfoRow label="Slide hiện tại" value={`${activeIdx + 1} / ${slides.length}`} />
                    <InfoRow label="Loại slide" value={activeSlide?.type} />
                    <InfoRow label="Template" value={TEMPLATES.find(t => t.id === templateId)?.name || templateId} />
                    <InfoRow label="Tiêu đề" value={activeSlide?.title || '—'} />
                    
                    <div style={{ marginTop: 20, borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: 15 }}>
                      <label style={{ display: 'block', fontSize: '0.85rem', color: 'rgba(255,255,255,0.45)', marginBottom: 8, fontWeight: 'bold' }}>Ghi chú diễn giả (Speaker Notes)</label>
                      <textarea
                        style={{
                          width: '100%',
                          height: 120,
                          background: 'rgba(255,255,255,0.05)',
                          border: '1px solid rgba(255,255,255,0.1)',
                          borderRadius: 6,
                          color: 'white',
                          padding: 8,
                          fontSize: '0.85rem',
                          resize: 'none',
                          outline: 'none',
                          transition: 'border-color 0.2s',
                        }}
                        placeholder="Nhập ghi chú hoặc lời thoại cho slide này..."
                        value={activeSlide?.notes || ''}
                        onChange={(e) => {
                          const updated = { ...activeSlide, notes: e.target.value };
                          handleSlideUpdate(updated);
                        }}
                        onFocus={(e) => e.target.style.borderColor = 'rgba(255,255,255,0.25)'}
                        onBlur={(e) => e.target.style.borderColor = 'rgba(255,255,255,0.1)'}
                      />
                    </div>

                    <div style={{ marginTop: 20 }}>
                      <p style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.4)', lineHeight: 1.6 }}>
                        💡 <strong>Hướng dẫn chỉnh sửa:</strong><br/>
                        Click trực tiếp vào văn bản trên slide để sửa. Sau khi sửa xong, bấm Tab hoặc click ra ngoài để lưu.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="e2-vertical-tabbar">
            <button className={`e2-vtab-btn ${rightTab === 'ai' ? 'active' : ''}`} onClick={() => handleTabClick('ai')}>
              <Sparkles size={18} />
              <span>AI Assistant</span>
            </button>
            <button className={`e2-vtab-btn ${rightTab === 'templates' ? 'active' : ''}`} onClick={() => handleTabClick('templates')}>
              <Palette size={18} />
              <span>Template</span>
            </button>
            <button className={`e2-vtab-btn ${rightTab === 'info' ? 'active' : ''}`} onClick={() => handleTabClick('info')}>
              <Info size={18} />
              <span>Slide info</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoRow({ label, value }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: '0.85rem' }}>
      <span style={{ color: 'rgba(255,255,255,0.45)' }}>{label}</span>
      <strong style={{ color: 'white', textTransform: 'capitalize', textAlign: 'right', maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis' }}>{value}</strong>
    </div>
  );
}

// Helper sinh mock slides nếu API chưa trả về slide
function getMockSlides(topic) {
  return [
    {
      id: 's1',
      type: 'title',
      title: topic,
      subtitle: 'Tài liệu thuyết trình được khởi tạo tự động bởi AI',
      imagePrompt: 'A beautiful slide layout',
      imageUrl: '',
      pageIndex: 0
    },
    {
      id: 's2',
      type: 'content',
      title: 'Giới thiệu tổng quan',
      bullets: [
        `Khái niệm cơ bản liên quan đến ${topic}`,
        'Các thành phần cốt lõi và nguyên lý hoạt động',
        'Tầm quan trọng trong bối cảnh hiện đại',
        'Mục tiêu và đối tượng hướng đến'
      ],
      imagePrompt: 'An analysis diagram',
      imageUrl: '',
      pageIndex: 1
    },
    {
      id: 's3',
      type: 'twoColumn',
      title: 'Phân tích Chi tiết',
      left: { heading: '✅ Cơ hội & Lợi ích', points: ['Tăng hiệu suất làm việc', 'Tự động hóa quy trình', 'Giảm thiểu sai sót con người'] },
      right: { heading: '⚠️ Thách thức & Rủi ro', points: ['Chi phí triển khai ban đầu cao', 'Yêu cầu bảo mật thông tin nghiêm ngặt', 'Sự phụ thuộc vào công nghệ'] },
      imagePrompt: 'A scale showing balance',
      imageUrl: '',
      pageIndex: 2
    },
    {
      id: 's4',
      type: 'quote',
      title: 'Góc nhìn Chuyên gia',
      quote: `"${topic} không chỉ là một công nghệ mới, nó là một cuộc cách mạng thay đổi cách chúng ta tư duy và làm việc hàng ngày."`,
      author: 'Dr. Alex Rivera',
      role: 'Giám đốc Nghiên cứu AI',
      imagePrompt: 'A professional portrait illustration',
      imageUrl: '',
      pageIndex: 3
    },
    {
      id: 's5',
      type: 'thankyou',
      title: 'Cảm ơn!',
      subtitle: 'Rất mong nhận được câu hỏi và đóng góp ý kiến.',
      contact: 'contact@genslideauto.com',
      imagePrompt: 'A simple thank you card',
      imageUrl: '',
      pageIndex: 4
    }
  ];
}
