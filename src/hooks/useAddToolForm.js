import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { buildDesc } from '../lib/toolUtils';
import { useAuthStore } from '../store/useAuthStore';
import { renameOrMergeAttribute, deleteAndTransferAttribute } from '../lib/attributeManagement';

export const useAddToolForm = ({ tools, onClose, onToolAdded }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  const [dbOptions, setDbOptions] = useState({
    Tipologia: [],
    Forma: [],
    Diametro: [],
    Ubicazione: [],
    Materiale: [],
    Rivestimento: [],
    Fornitore: [],
    Lavorazione: [],
    Passo: [],
    Tolleranza: [],
    Raggio: [],
    Angolo: [],
    Stato: []
  });

  const [customInputFields, setCustomInputFields] = useState({
    Tipologia: false,
    Forma: false,
    Diametro: false,
    Ubicazione: false,
    Materiale: false,
    Rivestimento: false,
    Fornitore: false,
    Lavorazione: false,
    Passo: false,
    Tolleranza: false,
    Raggio: false,
    Angolo: false,
    Stato: false
  });

  const [formData, setFormData] = useState({
    Tipologia: '',
    Forma: '',
    Diametro: '',
    Raggio: '',
    Codice: '',
    Ubicazione: '',
    'Quantità': 1,
    Materiale: '',
    Stato: 'NUOVO',
    Lunghezza: '',
    Passo: '',
    Tolleranza: '',
    Angolo: '',
    Rivestimento: '',
    Fornitore: '',
    Lavorazione: '',
    'Serial Number': ''
  });

  useEffect(() => {
    const keys = ['Tipologia', 'Forma', 'Diametro', 'Ubicazione', 'Materiale', 'Rivestimento', 'Fornitore', 'Lavorazione', 'Passo', 'Tolleranza', 'Raggio', 'Angolo', 'Stato'];

    const mergeCustomOptions = (optionsObj) => {
      try {
        const cached = JSON.parse(localStorage.getItem('berc_custom_tool_options') || '{}');
        keys.forEach(key => {
          if (cached[key] && Array.isArray(cached[key])) {
            optionsObj[key] = [...new Set([...(optionsObj[key] || []), ...cached[key]])].sort((a, b) => 
              a.toString().localeCompare(b.toString(), undefined, { numeric: true, sensitivity: 'base' })
            );
          }
        });
      } catch {
        /* ignore */
      }
      return optionsObj;
    };

    if (tools && tools.length > 0) {
      const processed = {};
      keys.forEach(key => {
        const values = tools
          .map(row => row[key])
          .filter(val => val !== null && val !== undefined && val !== '');
        processed[key] = [...new Set(values)].sort((a, b) => 
          a.toString().localeCompare(b.toString(), undefined, { numeric: true, sensitivity: 'base' })
        );
      });
      setDbOptions(mergeCustomOptions(processed));
    } else {
        const fetchExistingOptions = async () => {
          try {
            const { data, error: fetchErr } = await supabase
              .from('Utensili_B1')
              .select('"Tipologia", "Forma", "Diametro", "Ubicazione", "Materiale", "Rivestimento", "Fornitore", "Lavorazione", "Passo", "Tolleranza", "Raggio", "Angolo", "Stato"');
            
            if (fetchErr) throw fetchErr;
            
            if (data) {
              const processed = {};
              const keys = ['Tipologia', 'Forma', 'Diametro', 'Ubicazione', 'Materiale', 'Rivestimento', 'Fornitore', 'Lavorazione', 'Passo', 'Tolleranza', 'Raggio', 'Angolo', 'Stato'];
              keys.forEach(key => {
                const values = data
                  .map(row => row[key])
                  .filter(val => val !== null && val !== undefined && val !== '');
                processed[key] = [...new Set(values)].sort((a, b) => 
                  a.toString().localeCompare(b.toString(), undefined, { numeric: true, sensitivity: 'base' })
                );
              });
              setDbOptions(mergeCustomOptions(processed));
            }
          } catch (err) {
            console.error('Error fetching database categories:', err);
          }
        };

        fetchExistingOptions();
      }
    }, [tools]);

  const isFieldVisible = useCallback((fieldName) => {
    const type = (formData.Tipologia || '').toUpperCase();
    const forma = (formData.Forma || '').toUpperCase();

    switch (fieldName) {
      case 'Forma':
        return type.includes('FRESA');
      case 'Raggio':
        return type.includes('FRESA') && (forma.includes('TORICA') || forma.includes('SFERICA'));
      case 'Passo':
        return type.includes('MASCHIO') || type.includes('SPACCAMASCHIO') || (type.includes('FRESA') && forma.includes('PETTINE'));
      case 'Tolleranza':
        return type.includes('ALESATORE') || type.includes('MASCHIO') || (type.includes('FRESA') && !forma.includes('CANDELA'));
      case 'Angolo':
        return type.includes('SVASATORE') || type.includes('SMUSSATORE') || type.includes('TRACCIATORE') || type.includes('PUNTA');
      case 'Lunghezza':
        return true;
      default:
        return true;
    }
  }, [formData.Tipologia, formData.Forma]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => {
      const updated = { ...prev, [name]: value };
      
      if (name === 'Tipologia') {
        const t = (value || '').toUpperCase();
        if (t.includes('FRESA')) updated.Lavorazione = 'Fresatura';
        else if (t.includes('PUNTA')) updated.Lavorazione = 'Foratura';
        else if (t.includes('MASCHIO') || t.includes('SPACCAMASCHIO')) updated.Lavorazione = 'Filettatura';
        else if (t.includes('TASTATORE')) updated.Lavorazione = 'Tastatura';
        else if (t.includes('LAMATORE')) updated.Lavorazione = 'Lamatura';
        else if (t.includes('ALESATORE')) updated.Lavorazione = 'Alesatura';
      }
      return updated;
    });

    if (fieldErrors[name]) {
      setFieldErrors(prev => ({ ...prev, [name]: null }));
    }
  };

  const handleNumberChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value !== '' ? Number(value) : '' }));
    if (fieldErrors[name]) {
      setFieldErrors(prev => ({ ...prev, [name]: null }));
    }
  };

  const toggleCustomField = (fieldName) => {
    setCustomInputFields(prev => ({ ...prev, [fieldName]: !prev[fieldName] }));
    setFormData(prev => ({ ...prev, [fieldName]: '' }));
    if (fieldErrors[fieldName]) {
      setFieldErrors(prev => ({ ...prev, [fieldName]: null }));
    }
  };

  const addNewOption = useCallback((fieldName, newValue) => {
    if (!newValue || !String(newValue).trim()) return;
    const trimmed = String(newValue).trim();

    setDbOptions(prev => {
      const currentList = prev[fieldName] || [];
      if (currentList.some(item => String(item).toLowerCase() === trimmed.toLowerCase())) {
        return prev;
      }
      const updated = [...currentList, trimmed].sort((a, b) => 
        a.toString().localeCompare(b.toString(), undefined, { numeric: true, sensitivity: 'base' })
      );
      return { ...prev, [fieldName]: updated };
    });

    setFormData(prev => {
      const updated = { ...prev, [fieldName]: trimmed };
      if (fieldName === 'Tipologia') {
        const t = trimmed.toUpperCase();
        if (t.includes('FRESA')) updated.Lavorazione = 'Fresatura';
        else if (t.includes('PUNTA')) updated.Lavorazione = 'Foratura';
        else if (t.includes('MASCHIO') || t.includes('SPACCAMASCHIO')) updated.Lavorazione = 'Filettatura';
        else if (t.includes('TASTATORE')) updated.Lavorazione = 'Tastatura';
        else if (t.includes('LAMATORE')) updated.Lavorazione = 'Lamatura';
        else if (t.includes('ALESATORE')) updated.Lavorazione = 'Alesatura';
      }
      return updated;
    });

    if (fieldErrors[fieldName]) {
      setFieldErrors(prev => ({ ...prev, [fieldName]: null }));
    }

    try {
      const cached = JSON.parse(localStorage.getItem('berc_custom_tool_options') || '{}');
      const list = cached[fieldName] || [];
      if (!list.some(item => String(item).toLowerCase() === trimmed.toLowerCase())) {
        cached[fieldName] = [...list, trimmed];
        localStorage.setItem('berc_custom_tool_options', JSON.stringify(cached));
      }
    } catch {
      /* ignore */
    }
  }, [fieldErrors]);

  const renameOption = useCallback(async (fieldName, oldValue, newValue) => {
    const res = await renameOrMergeAttribute({ fieldName, oldValue, newValue });
    const cleanOld = String(oldValue ?? '').trim();
    const cleanNew = String(res?.newValue ?? newValue).trim();

    setDbOptions(prev => {
      const currentList = (prev[fieldName] || []).filter(item => String(item).trim() !== cleanOld);
      if (cleanNew && !currentList.some(item => String(item).trim().toLowerCase() === cleanNew.toLowerCase())) {
        currentList.push(cleanNew);
      }
      currentList.sort((a, b) =>
        a.toString().localeCompare(b.toString(), undefined, { numeric: true, sensitivity: 'base' })
      );
      return { ...prev, [fieldName]: currentList };
    });

    setFormData(prev => ({
      ...prev,
      [fieldName]: cleanNew
    }));

    if (fieldErrors[fieldName]) {
      setFieldErrors(prev => ({ ...prev, [fieldName]: null }));
    }

    return res;
  }, [fieldErrors]);

  const deleteOption = useCallback(async (fieldName, oldValue, targetValue) => {
    const res = await deleteAndTransferAttribute({ fieldName, oldValue, targetValue });
    const cleanOld = String(oldValue ?? '').trim();
    const cleanTarget = String(res?.newValue ?? targetValue ?? '').trim();

    setDbOptions(prev => {
      const currentList = (prev[fieldName] || []).filter(item => String(item).trim() !== cleanOld);
      if (cleanTarget && !currentList.some(item => String(item).trim().toLowerCase() === cleanTarget.toLowerCase())) {
        currentList.push(cleanTarget);
      }
      currentList.sort((a, b) =>
        a.toString().localeCompare(b.toString(), undefined, { numeric: true, sensitivity: 'base' })
      );
      return { ...prev, [fieldName]: currentList };
    });

    setFormData(prev => ({
      ...prev,
      [fieldName]: cleanTarget
    }));

    if (fieldErrors[fieldName]) {
      setFieldErrors(prev => ({ ...prev, [fieldName]: null }));
    }

    return res;
  }, [fieldErrors]);

  const validateForm = () => {
    const errors = {};

    if (!formData.Codice || !formData.Codice.trim()) {
      errors.Codice = "Il codice aziendale è obbligatorio.";
    }

    if (!formData['Serial Number'] || !formData['Serial Number'].trim()) {
      errors['Serial Number'] = "Il codice produttore è obbligatorio.";
    }

    if (!formData.Fornitore || !formData.Fornitore.trim()) {
      errors.Fornitore = "Il fornitore è obbligatorio.";
    }

    if (!formData.Tipologia || !formData.Tipologia.trim()) {
      errors.Tipologia = "La tipologia dell'utensile è obbligatoria.";
    }

    if (!formData.Diametro || !String(formData.Diametro).trim()) {
      errors.Diametro = "Il diametro nominale è obbligatorio.";
    }

    if (!formData.Ubicazione || !formData.Ubicazione.trim()) {
      errors.Ubicazione = "L'ubicazione a magazzino è obbligatoria.";
    }

    if (formData['Quantità'] === '' || formData['Quantità'] === undefined || Number(formData['Quantità']) < 0) {
      errors['Quantità'] = "La quantità iniziale deve essere maggiore o uguale a zero.";
    }

    // Validazione attributi indispensabili reattivi
    const t = (formData.Tipologia || '').toUpperCase();
    const forma = (formData.Forma || '').toUpperCase();

    if (t.includes('FRESA')) {
      if (!formData.Forma || !formData.Forma.trim()) {
        errors.Forma = "La forma è obbligatoria per le frese (es. Candela, Torica, Sferica).";
      } else if ((forma.includes('TORICA') || forma.includes('SFERICA')) && (!formData.Raggio || !String(formData.Raggio).trim())) {
        errors.Raggio = "Il raggio di punta è obbligatorio per frese toriche o sferiche.";
      }
    }

    if (t.includes('MASCHIO') || t.includes('SPACCAMASCHIO')) {
      if (!formData.Passo || !String(formData.Passo).trim()) {
        errors.Passo = "Il passo di filettatura è obbligatorio per i maschi.";
      }
    }

    if (t.includes('SVASATORE') || t.includes('SMUSSATORE')) {
      if (!formData.Angolo || !String(formData.Angolo).trim()) {
        errors.Angolo = "L'angolo di svasatura è obbligatorio (es. 90°, 60°).";
      }
    }

    if (t.includes('ALESATORE')) {
      if (!formData.Tolleranza || !formData.Tolleranza.trim()) {
        errors.Tolleranza = "La tolleranza è obbligatoria per gli alesatori (es. H7).";
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!validateForm()) {
      return;
    }

    setIsLoading(true);
    try {
      const dataToInsert = { ...formData };
      
      Object.keys(dataToInsert).forEach(key => {
        if (dataToInsert[key] === '') {
          dataToInsert[key] = null;
        }
      });
      
      const fieldsToCheck = ['Forma', 'Raggio', 'Passo', 'Tolleranza', 'Angolo'];
      fieldsToCheck.forEach(field => {
        if (!isFieldVisible(field)) {
          dataToInsert[field] = null;
        }
      });

      dataToInsert['Quantità'] = Number(formData['Quantità']) || 0;
      dataToInsert['Descrizione Originale'] = buildDesc(dataToInsert);

      const { data: insertedData, error: insertErr } = await supabase
        .from('Utensili_B1')
        .insert([dataToInsert])
        .select();

      if (insertErr) throw insertErr;

      const createdTool = insertedData?.[0];
      if (createdTool?.id) {
        const currentUser = useAuthStore.getState().currentUser;
        const operatorName = currentUser ? `${currentUser.nome} ${currentUser.cognome}`.trim() : 'Admin';
        const qty = Number(createdTool['Quantità']) || 0;

        try {
          await supabase.from('movements_history').insert({
            tool_id: createdTool.id,
            tipo_operazione: 'creazione',
            quantita: qty,
            operatore: operatorName || 'Admin',
            operatore_destinatario: null,
            dettagli: {
              tipo: 'creazione',
              note: 'Nuovo articolo a catalogo',
              giacenza_iniziale: qty
            },
            created_at: new Date().toISOString()
          });
        } catch (histErr) {
          console.warn('Errore registrazione movements_history creazione:', histErr);
        }
      }

      setShowSuccess(true);
      setTimeout(() => {
        if (onToolAdded) {
          onToolAdded();
        }
        if (onClose) {
          onClose();
        }
      }, 1500);
    } catch (err) {
      console.error(err);
      setError("Errore durante l'inserimento: " + (err.message || err));
    } finally {
      setIsLoading(false);
    }
  };

  return {
    isLoading,
    showSuccess,
    error,
    fieldErrors,
    dbOptions,
    customInputFields,
    formData,
    isFieldVisible,
    handleChange,
    handleNumberChange,
    toggleCustomField,
    addNewOption,
    renameOption,
    deleteOption,
    handleSubmit
  };
};
