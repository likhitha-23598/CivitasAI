// Minimal in-page chatbot behavior. Replace stubbed response with backend later.
(function () {
  var toggleBtn = document.querySelector('.chatbot-toggle');
  var container = document.getElementById('chatbot');
  var closeBtn = document.getElementById('chatbot-close');
  var input = document.getElementById('chatbot-input');
  var send = document.getElementById('chatbot-send');
  var messages = document.getElementById('chatbot-messages');

  function appendMessage(role, text) {
    var wrapper = document.createElement('div');
    wrapper.className = 'chatbot-message ' + role;
    var bubble = document.createElement('div');
    bubble.className = 'bubble';
    bubble.textContent = text;
    wrapper.appendChild(bubble);
    messages.appendChild(wrapper);
    messages.scrollTop = messages.scrollHeight;
  }

  function stubAnswer(userText) {
    // Simple rules to reflect the platform's fixed response idea.
    var lower = userText.toLowerCase();
    if (lower.includes('insurance') || lower.includes('policy')) {
      return (
        'Summary: Your policy covers hospitalization with co-pay.
Key Points: Coverage 5L, Network hospitals only, 2-year waiting for pre-existing.
Red Flags: High deductible of 25%. Sub-limit on room rent.
Pros: Premium reasonable. Cons: Limited maternity benefits.'
      );
    }
    if (lower.includes('tax') || lower.includes('policy') || lower.includes('government')) {
      return (
        'Impact Summary: Expect slight increase in monthly take-home deductions.
Daily Life Impact: Fuel and telecom may cost more.
Who Benefits: Salaried with 80C investments.
Action: Keep Form-16, update declarations.'
      );
    }
    return 'I provide concise summaries, key points, and red flags. Ask about insurance, jobs, or policies.';
  }

  function handleSend() {
    var text = (input.value || '').trim();
    if (!text) return;
    appendMessage('user', text);
    input.value = '';
    // Simulate AI response
    setTimeout(function(){
      appendMessage('bot', stubAnswer(text));
    }, 300);
  }

  toggleBtn && toggleBtn.addEventListener('click', function(){
    container.style.display = container.style.display === 'flex' ? 'none' : 'flex';
  });

  closeBtn && closeBtn.addEventListener('click', function(){
    container.style.display = 'none';
  });

  send && send.addEventListener('click', handleSend);
  input && input.addEventListener('keydown', function(e){
    if (e.key === 'Enter') handleSend();
  });
})();


