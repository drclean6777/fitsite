(() => {
  const $ = (id) => document.getElementById(id);
  const rad = (d) => d * Math.PI / 180;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 자세: [정강이, 허벅지, 몸통, 위팔, 아래팔] 각도. 다리·몸통은 위쪽, 팔은 아래쪽이 0도
  const MOVES = {
    chair: { poses: [[5, -85, 8, 28, 78], [16, -72, 40, 45, 75], [0, 0, 0, 4, 12]], label: '의자에서 일어나는 사람 그림',
      behind: '<path class="wood" d="M82 200V420M82 336H190M182 336V420"/>', load: '' },
    bag: { poses: [[8, -45, 55, 0, 0], [4, -24, 30, 0, 0], [0, 0, 0, 4, 10]], label: '바닥의 장바구니를 드는 사람 그림',
      behind: '', load: '<path class="limb strap" d="M-20 38C-20 -10 20 -10 20 38"/><path class="load" d="M-38 36H38L32 108H-32Z"/>' },
    shelf: { poses: [[0, 0, 0, 15, 115], [0, 0, 0, 65, 125], [0, 0, 0, 125, 110]], label: '선반에 상자를 올리는 사람 그림',
      behind: '<path class="wood" d="M334 76H426M418 76V110"/>', load: '<rect class="load" y="-46" width="64" height="58" rx="5"/>' },
  };
  const move = ([x, y], len, a, dir) => [x + len * Math.sin(rad(a)), y + dir * len * Math.cos(rad(a))];
  const line = (...pts) => 'M' + pts.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L');

  document.querySelectorAll('.screen').forEach((screen) => {
    const { poses, label, behind, load } = MOVES[screen.dataset.move];
    screen.querySelector('.stage').innerHTML = `<svg viewBox="30 0 400 440" role="img" aria-label="${label}">
      <path class="floor" d="M50 424H410"/>${behind}
      <path class="limb leg"/><path class="limb shoe" d="M218 412H252"/><path class="limb torso"/>
      <g class="head"><circle class="hair" cx="-7" cy="-4" r="31"/><circle class="hair" cx="-32" cy="10" r="14"/><circle class="skin" cx="4" cy="3" r="25"/><path class="hair" d="M-22 -4C-16 -30 22 -34 29 -8C12 -8 2 -14 -4 -16C-6 -6 -12 0 -22 -4Z"/></g>
      <g class="held">${load}</g><path class="limb forearm"/><path class="limb upperarm"/></svg>`;
    const part = (name) => screen.querySelector('svg .' + name);

    function draw([shin, thigh, torso, upper, fore]) {
      const ankle = [225, 398];
      const knee = move(ankle, 86, shin, -1), hip = move(knee, 88, thigh, -1), shoulder = move(hip, 100, torso, -1);
      const elbow = move(shoulder, 60, upper, 1), hand = move(elbow, 56, fore, 1);
      const head = move(shoulder, 60, torso * 0.6, -1);
      part('leg').setAttribute('d', line(ankle, knee, hip));
      part('torso').setAttribute('d', line(hip, shoulder));
      part('upperarm').setAttribute('d', line(shoulder, elbow));
      part('forearm').setAttribute('d', line(elbow, hand));
      part('head').setAttribute('transform', `translate(${head}) rotate(${torso * 0.35})`);
      part('held').setAttribute('transform', `translate(${hand})`);
    }

    let frame, ended = false;
    screen.querySelector('button').addEventListener('click', () => {
      cancelAnimationFrame(frame);
      // 움직임을 줄인 기기에서는 시작 자세와 끝 자세만 바꿔 보여 준다
      if (still) { ended = !ended; return draw(poses[ended ? 2 : 0]); }
      let start;
      // 천천히 올라갔다가 잠깐 멈추고 처음 자세로 돌아온다
      const step = (now) => {
        start ??= now;
        const s = (now - start) / 1000;
        const t = s < 2.2 ? s / 2.2 : s < 3 ? 1 : Math.max(0, 1 - (s - 3) / 2.2);
        const e = t * t * (3 - 2 * t) * 2, i = Math.min(1, Math.floor(e)), k = e - i;
        draw(poses[i].map((v, j) => v + (poses[i + 1][j] - v) * k));
        if (s < 5.2) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    });
    draw(poses[0]);
  });

  document.querySelectorAll('.qa button').forEach((b) => b.addEventListener('click', () => {
    b.setAttribute('aria-expanded', b.closest('.qa').classList.toggle('open'));
  }));

  document.documentElement.classList.add('js');
  const reveal = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('seen'); reveal.unobserve(e.target); }
  }));
  document.querySelectorAll('.reveal').forEach((n) => reveal.observe(n));

  const form = $('form'), error = $('error'), submit = form.querySelector('[type=submit]');
  const fail = (text, field) => {
    error.textContent = text;
    error.hidden = false;
    if (field) { field.setAttribute('aria-invalid', 'true'); field.focus(); }
  };
  form.addEventListener('input', (e) => e.target.removeAttribute('aria-invalid'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    error.hidden = true;
    const name = $('name'), contact = $('contact'), consent = $('consent');
    if (!name.value.trim()) return fail('이름을 적어 주세요.', name);
    if (!contact.value.trim()) return fail('연락받으실 연락처를 적어 주세요.', contact);
    if (!consent.checked) return fail('개인정보 수집·이용에 동의해 주세요.', consent);
    submit.disabled = true;
    submit.textContent = '보내는 중';
    try {
      const r = await fetch('/api/inquiry', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.value, contact: contact.value, message: $('message').value, website: $('website').value, consent: consent.checked }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) return fail(data.error || '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.');
      form.hidden = true;
      $('done').hidden = false;
      $('done').focus();
    } catch {
      fail('인터넷 연결을 확인하고 다시 눌러 주세요.');
    } finally {
      submit.disabled = false;
      submit.textContent = '상담 신청하기';
    }
  });
})();
