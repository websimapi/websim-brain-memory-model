import * as React from 'react';
import * as ReactDOM from 'react-dom/client';

// Initialize WebsimSocket
const room = new WebsimSocket();

// Brain regions with their functions
const BRAIN_REGIONS = {
  cerebralCortex: {
    name: 'Cerebral Cortex',
    description: 'Stores long-term memories and complex knowledge',
    color: '#8e44ad',
    memoryType: 'knowledge',
  },
  occipitalLobe: {
    name: 'Occipital Lobe',
    description: 'Processes and stores visual memories',
    color: '#2980b9',
    memoryType: 'visual',
  },
  temporalLobe: {
    name: 'Temporal Lobe',
    description: 'Stores auditory memories and language information',
    color: '#27ae60',
    memoryType: 'auditory',
  },
  parietalLobe: {
    name: 'Parietal Lobe',
    description: 'Processes spatial and touch-related memories',
    color: '#e67e22',
    memoryType: 'spatial',
  },
  motorCortex: {
    name: 'Motor Cortex',
    description: 'Stores memories related to movement patterns',
    color: '#d35400',
    memoryType: 'motor',
  },
  amygdala: {
    name: 'Amygdala',
    description: 'Processes and stores emotional memories',
    color: '#c0392b',
    memoryType: 'emotional',
  },
  hippocampus: {
    name: 'Hippocampus',
    description: 'Forms and organizes new memories',
    color: '#16a085',
    memoryType: 'formation',
  },
  prefrontalCortex: {
    name: 'Prefrontal Cortex',
    description: 'Retrieves and processes stored memories',
    color: '#3498db',
    memoryType: 'retrieval',
  }
};

function App() {
  const [activeRegion, setActiveRegion] = React.useState(null);
  const [memories, setMemories] = React.useState([]);
  const [inputMemory, setInputMemory] = React.useState('');
  const [username, setUsername] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [conversationHistory, setConversationHistory] = React.useState([]);

  // Get username on component mount
  React.useEffect(() => {
    const fetchUsername = async () => {
      try {
        const creator = await window.websim.getCreatedBy();
        setUsername(creator.username);
      } catch (error) {
        console.error('Error fetching username:', error);
      }
    };
    fetchUsername();
    
    // Load conversation history from localStorage
    const savedHistory = localStorage.getItem('brainModelConversationHistory');
    if (savedHistory) {
      setConversationHistory(JSON.parse(savedHistory));
    }
  }, []);

  // Subscribe to memory changes based on active region
  React.useEffect(() => {
    if (!activeRegion) return;
    
    const unsubscribe = room.collection('memory')
      .filter({ memoryType: BRAIN_REGIONS[activeRegion].memoryType })
      .subscribe((newMemories) => {
        setMemories(newMemories);
      });
    
    return () => unsubscribe();
  }, [activeRegion]);

  // Save conversation history to localStorage whenever it changes
  React.useEffect(() => {
    if (conversationHistory.length > 0) {
      localStorage.setItem('brainModelConversationHistory', JSON.stringify(conversationHistory));
    }
  }, [conversationHistory]);

  const handleRegionClick = (region) => {
    setActiveRegion(region);
  };

  const processMemoryWithLLM = async (memoryText, memoryType) => {
    setLoading(true);
    
    try {
      // Add the new memory to conversation history
      const newMessage = {
        role: "user",
        content: memoryText,
      };
      
      const updatedHistory = [...conversationHistory, newMessage].slice(-10);
      setConversationHistory(updatedHistory);
      
      // Process with LLM based on memory type
      const systemPrompt = getSystemPromptForMemoryType(memoryType);
      
      const completion = await websim.chat.completions.create({
        messages: [
          {
            role: "system",
            content: systemPrompt,
          },
          ...updatedHistory,
        ],
        json: true
      });
      
      // Parse the LLM response and add it to conversation history
      const response = JSON.parse(completion.content);
      
      const assistantMessage = {
        role: "assistant",
        content: JSON.stringify(response)
      };
      
      setConversationHistory([...updatedHistory, assistantMessage]);
      
      return response;
    } catch (error) {
      console.error('Error processing memory with LLM:', error);
      return {
        processedMemory: memoryText,
        emotionalResponse: "neutral",
        importance: 3,
        connections: []
      };
    } finally {
      setLoading(false);
    }
  };
  
  const getSystemPromptForMemoryType = (memoryType) => {
    const basePrompt = `You are a brain simulator that processes memories based on brain region functions. 
    Analyze the memory provided and process it as if you were the ${BRAIN_REGIONS[activeRegion].name}.
    Respond with JSON in this format:
    {
      "processedMemory": string, // A slightly enhanced or contextualized version of the memory
      "emotionalResponse": string, // One of: "positive", "negative", "neutral", "mixed"
      "importance": number, // From 1-5, how important this memory seems
      "connections": array // List of potential related concepts or memories
    }`;
    
    switch (memoryType) {
      case 'visual':
        return basePrompt + ' Focus on visual details, colors, shapes, and spatial arrangements.';
      case 'auditory':
        return basePrompt + ' Focus on sounds, language patterns, and verbal information.';
      case 'emotional':
        return basePrompt + ' Focus intensely on emotional content and emotional responses.';
      case 'spatial':
        return basePrompt + ' Focus on locations, spatial relationships, and movement through space.';
      case 'motor':
        return basePrompt + ' Focus on physical movements, coordination, and muscle memory.';
      case 'knowledge':
        return basePrompt + ' Focus on facts, concepts, and abstract information.';
      case 'formation':
        return basePrompt + ' Focus on organizing and connecting this memory to existing knowledge.';
      case 'retrieval':
        return basePrompt + ' Focus on recalling related memories and creating a coherent narrative.';
      default:
        return basePrompt;
    }
  };

  const storeMemory = async () => {
    if (!inputMemory.trim() || !activeRegion) return;
    
    try {
      setLoading(true);
      
      // Process the memory with LLM
      const processedData = await processMemoryWithLLM(
        inputMemory, 
        BRAIN_REGIONS[activeRegion].memoryType
      );
      
      // Store the processed memory in the database
      await room.collection('memory').create({
        memoryType: BRAIN_REGIONS[activeRegion].memoryType,
        content: processedData.processedMemory,
        rawContent: inputMemory,
        emotionalResponse: processedData.emotionalResponse,
        importance: processedData.importance,
        connections: processedData.connections,
        regionName: BRAIN_REGIONS[activeRegion].name
      });
      
      // Clear input
      setInputMemory('');
      
    } catch (error) {
      console.error('Error storing memory:', error);
    } finally {
      setLoading(false);
    }
  };
  
  const retrieveMemories = async () => {
    if (!activeRegion) return;
    
    try {
      setLoading(true);
      
      // For prefrontal cortex (retrieval), we process differently
      if (BRAIN_REGIONS[activeRegion].memoryType === 'retrieval') {
        // We'll use the input as a search query to find related memories
        if (!inputMemory.trim()) {
          alert('Please enter a memory cue to retrieve memories');
          return;
        }
        
        // Get all memories to search through
        const allMemories = [];
        Object.keys(BRAIN_REGIONS).forEach(region => {
          if (region !== 'prefrontalCortex') {
            const regionMemories = room.collection('memory')
              .filter({ memoryType: BRAIN_REGIONS[region].memoryType })
              .getList();
            allMemories.push(...regionMemories);
          }
        });
        
        // Use LLM to find related memories
        const completion = await websim.chat.completions.create({
          messages: [
            {
              role: "system",
              content: `You are the prefrontal cortex searching through memories. 
              Given the search cue: "${inputMemory}", find the most relevant memories from this list:
              ${JSON.stringify(allMemories.map(m => ({ 
                id: m.id,
                content: m.content,
                type: m.memoryType,
                region: m.regionName
              })))}
              
              Return a JSON array of the most relevant memory IDs and an explanation for each:
              [
                {
                  "id": string,
                  "relevance": string // Short explanation of why this memory is relevant
                }
              ]`
            }
          ],
          json: true
        });
        
        const relevantMemoryIds = JSON.parse(completion.content);
        
        // Filter the memories to only include the relevant ones
        const retrievedMemories = allMemories.filter(memory => 
          relevantMemoryIds.some(item => item.id === memory.id)
        );
        
        // Add relevance explanations
        const memoriesWithRelevance = retrievedMemories.map(memory => {
          const relevanceInfo = relevantMemoryIds.find(item => item.id === memory.id);
          return {
            ...memory,
            relevance: relevanceInfo ? relevanceInfo.relevance : null
          };
        });
        
        setMemories(memoriesWithRelevance);
      }
      
    } catch (error) {
      console.error('Error retrieving memories:', error);
    } finally {
      setLoading(false);
    }
  };
  
  return (
    <div className="container">
      <header className="app-header">
        <h1 className="app-title">Brain Memory Model</h1>
        <p className="app-subtitle">Interact with different brain regions to store and retrieve memories</p>
      </header>
      
      <div className="brain-container">
        <div className="brain-model">
          <svg className="brain-svg" viewBox="0 0 500 400">
            {/* Cerebral Cortex (outer layer) */}
            <path 
              d="M150,100 C200,50 300,50 350,100 C400,150 400,250 350,300 C300,350 200,350 150,300 C100,250 100,150 150,100 Z" 
              className={`brain-region ${activeRegion === 'cerebralCortex' ? 'active' : ''}`}
              fill={BRAIN_REGIONS.cerebralCortex.color}
              onClick={() => handleRegionClick('cerebralCortex')}
            />
            
            {/* Occipital Lobe */}
            <circle 
              cx="250" 
              cy="320" 
              r="40" 
              className={`brain-region ${activeRegion === 'occipitalLobe' ? 'active' : ''}`}
              fill={BRAIN_REGIONS.occipitalLobe.color}
              onClick={() => handleRegionClick('occipitalLobe')}
            />
            
            {/* Temporal Lobe */}
            <ellipse 
              cx="160" 
              cy="230" 
              rx="45" 
              ry="35" 
              className={`brain-region ${activeRegion === 'temporalLobe' ? 'active' : ''}`}
              fill={BRAIN_REGIONS.temporalLobe.color}
              onClick={() => handleRegionClick('temporalLobe')}
            />
            
            {/* Parietal Lobe */}
            <ellipse 
              cx="340" 
              cy="230" 
              rx="45" 
              ry="35" 
              className={`brain-region ${activeRegion === 'parietalLobe' ? 'active' : ''}`}
              fill={BRAIN_REGIONS.parietalLobe.color}
              onClick={() => handleRegionClick('parietalLobe')}
            />
            
            {/* Motor Cortex */}
            <ellipse 
              cx="250" 
              cy="130" 
              rx="60" 
              ry="30" 
              className={`brain-region ${activeRegion === 'motorCortex' ? 'active' : ''}`}
              fill={BRAIN_REGIONS.motorCortex.color}
              onClick={() => handleRegionClick('motorCortex')}
            />
            
            {/* Amygdala */}
            <circle 
              cx="200" 
              cy="200" 
              r="25" 
              className={`brain-region ${activeRegion === 'amygdala' ? 'active' : ''}`}
              fill={BRAIN_REGIONS.amygdala.color}
              onClick={() => handleRegionClick('amygdala')}
            />
            
            {/* Hippocampus */}
            <path 
              d="M220,180 C240,170 260,170 280,180 C260,200 240,200 220,180 Z" 
              className={`brain-region ${activeRegion === 'hippocampus' ? 'active' : ''}`}
              fill={BRAIN_REGIONS.hippocampus.color}
              onClick={() => handleRegionClick('hippocampus')}
            />
            
            {/* Prefrontal Cortex */}
            <path 
              d="M230,80 C240,70 260,70 270,80 C280,90 280,110 270,120 C260,130 240,130 230,120 C220,110 220,90 230,80 Z" 
              className={`brain-region ${activeRegion === 'prefrontalCortex' ? 'active' : ''}`}
              fill={BRAIN_REGIONS.prefrontalCortex.color}
              onClick={() => handleRegionClick('prefrontalCortex')}
            />
          </svg>
        </div>
        
        <div className="memory-interface">
          {activeRegion ? (
            <>
              <h2 className="region-title">{BRAIN_REGIONS[activeRegion].name}</h2>
              <p className="region-description">{BRAIN_REGIONS[activeRegion].description}</p>
              
              <div className="memory-input">
                <label className="memory-input-label">
                  {BRAIN_REGIONS[activeRegion].memoryType === 'retrieval' 
                    ? 'Enter memory cue to retrieve:' 
                    : 'Enter new memory:'}
                </label>
                <textarea 
                  value={inputMemory}
                  onChange={(e) => setInputMemory(e.target.value)}
                  placeholder={BRAIN_REGIONS[activeRegion].memoryType === 'retrieval' 
                    ? 'e.g., family vacation, childhood friend...' 
                    : 'Type your memory here...'}
                ></textarea>
              </div>
              
              <button 
                className="memory-button"
                onClick={BRAIN_REGIONS[activeRegion].memoryType === 'retrieval' 
                  ? retrieveMemories 
                  : storeMemory}
                disabled={loading}
              >
                {loading ? 'Processing...' : (BRAIN_REGIONS[activeRegion].memoryType === 'retrieval' 
                  ? 'Retrieve Memories' 
                  : 'Store Memory')}
              </button>
              
              <div className="memory-list">
                {memories.length > 0 ? (
                  memories.map((memory) => (
                    <div key={memory.id} className="memory-item">
                      <p className="memory-content">{memory.content}</p>
                      
                      {memory.emotionalResponse && (
                        <div className="memory-emotion">
                          <span className="memory-emotion-label">Emotional response:</span>
                          <span>{memory.emotionalResponse}</span>
                        </div>
                      )}
                      
                      {memory.relevance && (
                        <div className="memory-emotion">
                          <span className="memory-emotion-label">Relevance:</span>
                          <span>{memory.relevance}</span>
                        </div>
                      )}
                      
                      <div className="memory-metadata">
                        <span>Stored in: {memory.regionName}</span>
                        <span>By: {memory.username}</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <p>No memories found in this region.</p>
                )}
              </div>
            </>
          ) : (
            <div style={{textAlign: 'center', marginTop: '40%'}}>
              <p>Select a brain region to interact with memories</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Update to use createRoot (React 18 method)
const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);