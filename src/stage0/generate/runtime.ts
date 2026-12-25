import { type Assembler, type Label, condition, register } from "../machine-code/assembler.ts";
import { type DataSection, header, object } from "../machine-code/data-section.ts";

const { rax, rcx, rdx, rbx, rsp, rbp, rsi, rdi, r8, r9, r10, r11, r14, r15 } = register;

export const nil = 1n;
export const finish_input = 2n;
export const instance = { step: 8, state: 16, sink: 24 } as const;

export interface Runtime {
  readonly equal: Label;
  readonly append: Label;
  readonly length: Label;
  readonly scalars: Label;
  readonly text_of: Label;
  readonly scalar: Label;
  readonly reverse: Label;
  readonly feed: Label;
  readonly collect_one: Label;
  readonly collect_many: Label;
  readonly trap: Label;
  readonly overflow: Label;
  readonly division: Label;
  readonly start: Label;
  readonly read_input: Label;
  readonly write: Label;
  readonly exit: Label;
  readonly checked_one: Label;
  readonly pack_bytes: Label;
  readonly program_arguments: Label;
  readonly open_file: Label;
  readonly remove_file: Label;
  readonly close_file: Label;
  readonly read_all: Label;
  readonly write_to: Label;
  readonly leave: Label;
  readonly is_unicode: Label;
}

const heap_size = 1n << 36n;
const stack_size = 1n << 32n;

export const emit_runtime = (asm: Assembler, data: DataSection): Runtime => {
  const routine = (body: () => void): Label => {
    const label = asm.label();
    asm.bind(label);
    body();
    return label;
  };

  const exit = routine(() => {
    asm.constant(rax, 231n);
    asm.system_call();
  });

  const write = routine(() => {
    const again = asm.label();
    const done = asm.label();
    asm.load(r8, rsi, 8);
    asm.load(r9, rsi, 16);
    asm.bind(again);
    asm.op("test", r9, r9);
    asm.jump_if(condition.equal, done);
    asm.op("mov", rsi, r8);
    asm.op("mov", rdx, r9);
    asm.constant(rax, 1n);
    asm.system_call();
    asm.op_constant("cmp", rax, 0);
    asm.jump_if(condition.less_equal, done);
    asm.op("add", r8, rax);
    asm.op("sub", r9, rax);
    asm.jump(again);
    asm.bind(done);
    asm.return();
  });

  const trap = routine(() => {
    asm.op("mov", rsi, rdi);
    asm.constant(rdi, 2n);
    asm.call(write);
    asm.constant(rdi, 70n);
    asm.jump(exit);
  });

  const trap_with = (message: string) =>
    routine(() => {
      asm.constant(rdi, BigInt(data.text(`${message}\n`)));
      asm.jump(trap);
    });
  const overflow = trap_with("a number left the range stage 0 supports");
  const division = trap_with("division by zero");
  const nothing_sent = trap_with("a machine halted without sending");
  const bad_scalar = trap_with("a number is not a Unicode scalar value");
  const bad_input = trap_with("the input is not UTF-8");

  const scalar = routine(() => {
    asm.op("mov", rax, rdi);
    asm.shift("sar", rdi, 1);
    asm.op_constant("cmp", rdi, 0x10ffff);
    asm.jump_if(condition.above, bad_scalar);
    asm.shift("shr", rdi, 11);
    asm.op_constant("cmp", rdi, 0x1b);
    asm.jump_if(condition.equal, bad_scalar);
    asm.return();
  });

  const is_encoded = routine(() => {
    const next = asm.label();
    const done = asm.label();
    const wrong = asm.label();
    asm.op("mov", rcx, r8);
    asm.bind(next);
    asm.op("cmp", rcx, r9);
    asm.jump_if(condition.above_equal, done);
    asm.load_byte(rax, rcx, 0);
    const single = asm.label();
    asm.op_constant("cmp", rax, 0x80);
    asm.jump_if(condition.below, single);
    asm.op_constant("cmp", rax, 0xc0);
    asm.jump_if(condition.below, wrong);
    for (const { size, limit, mask, least } of [
      { size: 2, limit: 0xe0, mask: 0x1f, least: 0x80 },
      { size: 3, limit: 0xf0, mask: 0x0f, least: 0x800 },
      { size: 4, limit: 0xf8, mask: 0x07, least: 0x10000 },
    ]) {
      const longer = asm.label();
      asm.op_constant("cmp", rax, limit);
      asm.jump_if(condition.above_equal, longer);
      asm.op_constant("and", rax, mask);
      for (let offset = 1; offset < size; offset += 1) {
        asm.load_byte(rdx, rcx, offset);
        asm.op_constant("xor", rdx, 0x80);
        asm.op_constant("cmp", rdx, 0x40);
        asm.jump_if(condition.above_equal, wrong);
        asm.shift("shl", rax, 6);
        asm.op("or", rax, rdx);
      }
      asm.op_constant("cmp", rax, least);
      asm.jump_if(condition.below, wrong);
      asm.op_constant("cmp", rax, 0x10ffff);
      asm.jump_if(condition.above, wrong);
      asm.shift("shr", rax, 11);
      asm.op_constant("cmp", rax, 0x1b);
      asm.jump_if(condition.equal, wrong);
      asm.op_constant("add", rcx, size);
      asm.jump(next);
      asm.bind(longer);
    }
    asm.jump(wrong);
    asm.bind(single);
    asm.op_constant("add", rcx, 1);
    asm.jump(next);
    asm.bind(done);
    asm.constant(rax, 1n);
    asm.return();
    asm.bind(wrong);
    asm.constant(rax, 0n);
    asm.return();
  });

  const map_memory = (size: bigint, flags: bigint) => {
    asm.constant(rdi, 0n);
    asm.constant(rsi, size);
    asm.constant(rdx, 3n);
    asm.constant(r10, flags);
    asm.constant(r8, -1n);
    asm.constant(r9, 0n);
    asm.constant(rax, 9n);
    asm.system_call();
  };

  const start = routine(() => {
    asm.pop(rbx);
    asm.op("mov", r14, rsp);
    map_memory(heap_size, 0x4022n);
    asm.op("mov", r15, rax);
    map_memory(stack_size, 0x4022n);
    asm.constant(rcx, stack_size);
    asm.op("add", rax, rcx);
    asm.op("mov", rsp, rax);
    asm.push(rbx);
    asm.return();
  });

  const read_all = routine(() => {
    const again = asm.label();
    const done = asm.label();
    asm.shift("sar", rdi, 1);
    asm.op("mov", r8, r15);
    asm.op("mov", r9, r15);
    asm.bind(again);
    asm.op("mov", rsi, r9);
    asm.constant(rdx, 1n << 20n);
    asm.constant(rax, 0n);
    asm.system_call();
    asm.op_constant("cmp", rax, 0);
    asm.jump_if(condition.less_equal, done);
    asm.op("add", r9, rax);
    asm.jump(again);
    asm.bind(done);
    asm.address(r15, r9, 7);
    asm.op_constant("and", r15, -8);
    asm.constant(rcx, header(object.text, 0));
    asm.store(r15, 0, rcx);
    asm.store(r15, 8, r8);
    asm.op("sub", r9, r8);
    asm.store(r15, 16, r9);
    asm.constant(rcx, 0n);
    asm.store(r15, 24, rcx);
    asm.op("mov", rax, r15);
    asm.op_constant("add", r15, 32);
    asm.return();
  });

  const text_is_encoded = () => {
    asm.load(r8, rdi, 8);
    asm.load(r9, rdi, 16);
    asm.op("add", r9, r8);
    asm.call(is_encoded);
  };

  const read_input = routine(() => {
    asm.constant(rdi, 1n);
    asm.call(read_all);
    asm.push(rax);
    asm.op("mov", rdi, rax);
    text_is_encoded();
    asm.op("test", rax, rax);
    asm.pop(rax);
    asm.jump_if(condition.equal, bad_input);
    asm.return();
  });

  const is_unicode = routine(() => {
    text_is_encoded();
    asm.op("add", rax, rax);
    asm.op_constant("add", rax, 1);
    asm.return();
  });

  const give_number = () => {
    asm.op("add", rax, rax);
    asm.op_constant("add", rax, 1);
    asm.return();
  };

  const terminated_path = routine(() => {
    asm.op("mov", r8, rsi);
    asm.load(rsi, rdi, 8);
    asm.load(rcx, rdi, 16);
    asm.op("mov", rdi, r15);
    asm.copy_bytes();
    asm.constant(rax, 0n);
    asm.store_byte(rdi, 0, rax);
    asm.op("mov", rdi, r15);
    asm.op("mov", rsi, r8);
    asm.return();
  });

  const open_file = routine(() => {
    asm.call(terminated_path);
    asm.shift("sar", rsi, 1);
    asm.shift("sar", rdx, 1);
    asm.constant(rax, 2n);
    asm.system_call();
    give_number();
  });

  const remove_file = routine(() => {
    asm.call(terminated_path);
    asm.constant(rax, 87n);
    asm.system_call();
    give_number();
  });

  const close_file = routine(() => {
    asm.shift("sar", rdi, 1);
    asm.constant(rax, 3n);
    asm.system_call();
    give_number();
  });

  const write_to = routine(() => {
    asm.shift("sar", rdi, 1);
    asm.call(write);
    asm.constant(rax, 1n);
    asm.return();
  });

  const leave = routine(() => {
    asm.shift("sar", rdi, 1);
    asm.jump(exit);
  });

  const program_arguments = routine(() => {
    const next = asm.label();
    const done = asm.label();
    const scan = asm.label();
    const ended = asm.label();
    asm.constant(rax, nil);
    asm.load(rcx, r14, 0);
    asm.bind(next);
    asm.op_constant("sub", rcx, 1);
    asm.jump_if(condition.below_equal, done);
    asm.op("mov", rsi, rcx);
    asm.shift("shl", rsi, 3);
    asm.op("add", rsi, r14);
    asm.load(rsi, rsi, 8);
    asm.op("mov", rdi, rsi);
    asm.bind(scan);
    asm.load_byte(rdx, rdi, 0);
    asm.op("test", rdx, rdx);
    asm.jump_if(condition.equal, ended);
    asm.op_constant("add", rdi, 1);
    asm.jump(scan);
    asm.bind(ended);
    asm.op("sub", rdi, rsi);
    asm.constant(rdx, header(object.text, 0));
    asm.store(r15, 0, rdx);
    asm.store(r15, 8, rsi);
    asm.store(r15, 16, rdi);
    asm.constant(rdx, 0n);
    asm.store(r15, 24, rdx);
    asm.constant(rdx, header(object.cons, 2));
    asm.store(r15, 32, rdx);
    asm.store(r15, 40, r15);
    asm.store(r15, 48, rax);
    asm.address(rax, r15, 32);
    asm.op_constant("add", r15, 56);
    asm.jump(next);
    asm.bind(done);
    asm.return();
  });

  const equal = asm.label();
  asm.bind(equal);
  {
    const yes = asm.label();
    const no = asm.label();
    const text = asm.label();
    const fields = asm.label();
    const bytes = asm.label();
    asm.op("cmp", rdi, rsi);
    asm.jump_if(condition.equal, yes);
    asm.op("mov", rax, rdi);
    asm.op("or", rax, rsi);
    asm.op_constant("and", rax, 7);
    asm.jump_if(condition.not_equal, no);
    asm.load(rax, rdi, 0);
    asm.load(rcx, rsi, 0);
    asm.op("cmp", rax, rcx);
    asm.jump_if(condition.not_equal, no);
    asm.op_constant("cmp", rax, object.text);
    asm.jump_if(condition.equal, text);
    asm.shift("shr", rax, 32);
    asm.bind(fields);
    asm.op_constant("sub", rax, 1);
    asm.jump_if(condition.below, yes);
    asm.op_constant("add", rdi, 8);
    asm.op_constant("add", rsi, 8);
    asm.push(rax);
    asm.push(rdi);
    asm.push(rsi);
    asm.load(rdi, rdi, 0);
    asm.load(rsi, rsi, 0);
    asm.call(equal);
    asm.op("mov", rcx, rax);
    asm.pop(rsi);
    asm.pop(rdi);
    asm.pop(rax);
    asm.op("test", rcx, rcx);
    asm.jump_if(condition.not_equal, fields);
    asm.jump(no);
    asm.bind(text);
    asm.load(rcx, rdi, 16);
    asm.load(rdx, rsi, 16);
    asm.op("cmp", rcx, rdx);
    asm.jump_if(condition.not_equal, no);
    asm.load(rdi, rdi, 8);
    asm.load(rsi, rsi, 8);
    asm.bind(bytes);
    asm.op_constant("sub", rcx, 1);
    asm.jump_if(condition.below, yes);
    asm.load_byte(rax, rdi, 0);
    asm.load_byte(rdx, rsi, 0);
    asm.op_constant("add", rdi, 1);
    asm.op_constant("add", rsi, 1);
    asm.op("cmp", rax, rdx);
    asm.jump_if(condition.equal, bytes);
    asm.bind(no);
    asm.constant(rax, 0n);
    asm.return();
    asm.bind(yes);
    asm.constant(rax, 1n);
    asm.return();
  }

  const append = routine(() => {
    const list = asm.label();
    const fresh = asm.label();
    const finish = asm.label();
    const copy = asm.label();
    const copied = asm.label();
    const right_only = asm.label();
    asm.op("mov", rax, rdi);
    asm.op_constant("and", rax, 7);
    asm.jump_if(condition.not_equal, right_only);
    asm.load(rax, rdi, 0);
    asm.op_constant("cmp", rax, object.text);
    asm.jump_if(condition.not_equal, list);
    asm.load(r8, rdi, 8);
    asm.load(r9, rdi, 16);
    asm.load(r10, rsi, 8);
    asm.load(r11, rsi, 16);
    asm.load(rbx, rdi, 24);
    asm.op("test", rbx, rbx);
    asm.jump_if(condition.equal, fresh);
    asm.load(rax, rbx, 0);
    asm.op("mov", rcx, r8);
    asm.op("add", rcx, r9);
    asm.op("cmp", rax, rcx);
    asm.jump_if(condition.not_equal, fresh);
    asm.op("add", rcx, r11);
    asm.load(rdx, rbx, 8);
    asm.op("cmp", rcx, rdx);
    asm.jump_if(condition.above, fresh);
    asm.store(rbx, 0, rcx);
    asm.op("mov", rdi, rax);
    asm.op("mov", rsi, r10);
    asm.op("mov", rcx, r11);
    asm.copy_bytes();
    asm.jump(finish);
    asm.bind(fresh);
    asm.op("mov", rbx, r15);
    asm.address(rdi, rbx, 16);
    asm.op("mov", rsi, r8);
    asm.op("mov", rcx, r9);
    asm.op("mov", r8, rdi);
    asm.copy_bytes();
    asm.op("mov", rsi, r10);
    asm.op("mov", rcx, r11);
    asm.copy_bytes();
    asm.store(rbx, 0, rdi);
    asm.op("mov", rax, r9);
    asm.op("add", rax, r11);
    asm.op("add", rdi, rax);
    asm.op_constant("add", rdi, 39);
    asm.op_constant("and", rdi, -8);
    asm.store(rbx, 8, rdi);
    asm.op("mov", r15, rdi);
    asm.bind(finish);
    asm.constant(rax, header(object.text, 0));
    asm.store(r15, 0, rax);
    asm.store(r15, 8, r8);
    asm.op("add", r9, r11);
    asm.store(r15, 16, r9);
    asm.store(r15, 24, rbx);
    asm.op("mov", rax, r15);
    asm.op_constant("add", r15, 32);
    asm.return();
    asm.bind(list);
    asm.op("mov", rax, r15);
    asm.constant(rdx, header(object.cons, 2));
    asm.bind(copy);
    asm.store(r15, 0, rdx);
    asm.load(rcx, rdi, 8);
    asm.store(r15, 8, rcx);
    asm.op("mov", r8, r15);
    asm.op_constant("add", r15, 24);
    asm.store(r8, 16, r15);
    asm.load(rdi, rdi, 16);
    asm.op_constant("cmp", rdi, Number(nil));
    asm.jump_if(condition.not_equal, copy);
    asm.bind(copied);
    asm.store(r8, 16, rsi);
    asm.return();
    asm.bind(right_only);
    asm.op("mov", rax, rsi);
    asm.return();
  });

  const length = routine(() => {
    const again = asm.label();
    const done = asm.label();
    asm.constant(rax, 1n);
    asm.bind(again);
    asm.op_constant("cmp", rdi, Number(nil));
    asm.jump_if(condition.equal, done);
    asm.load(rdi, rdi, 16);
    asm.op_constant("add", rax, 2);
    asm.jump(again);
    asm.bind(done);
    asm.return();
  });

  const scalars = routine(() => {
    const again = asm.label();
    const done = asm.label();
    asm.load(rcx, rdi, 16);
    asm.load(rdi, rdi, 8);
    asm.constant(rax, 1n);
    asm.bind(again);
    asm.op_constant("sub", rcx, 1);
    asm.jump_if(condition.below, done);
    asm.load_byte(rdx, rdi, 0);
    asm.op_constant("add", rdi, 1);
    asm.op_constant("and", rdx, 0xc0);
    asm.op_constant("cmp", rdx, 0x80);
    asm.jump_if(condition.equal, again);
    asm.op_constant("add", rax, 2);
    asm.jump(again);
    asm.bind(done);
    asm.return();
  });

  const ascii = data.table(Array.from({ length: 0x80 }, (_, scalar) => data.text(String.fromCodePoint(scalar))));
  const text_of = routine(() => {
    const two = asm.label();
    const three = asm.label();
    const four = asm.label();
    const finish = asm.label();
    const put = (offset: number, shift: number, lead: number, mask: number) => {
      asm.op("mov", rax, rdi);
      if (shift > 0) asm.shift("shr", rax, shift);
      asm.op_constant("and", rax, mask);
      asm.op_constant("or", rax, lead);
      asm.store_byte(r15, offset, rax);
    };
    asm.shift("sar", rdi, 1);
    asm.op_constant("cmp", rdi, 0x80);
    asm.jump_if(condition.above_equal, two);
    asm.shift("shl", rdi, 3);
    asm.load(rax, rdi, ascii);
    asm.return();
    asm.bind(two);
    asm.op_constant("cmp", rdi, 0x800);
    asm.jump_if(condition.above_equal, three);
    put(32, 6, 0xc0, 0x1f);
    put(33, 0, 0x80, 0x3f);
    asm.constant(rcx, 2n);
    asm.jump(finish);
    asm.bind(three);
    asm.op_constant("cmp", rdi, 0x10000);
    asm.jump_if(condition.above_equal, four);
    put(32, 12, 0xe0, 0x0f);
    put(33, 6, 0x80, 0x3f);
    put(34, 0, 0x80, 0x3f);
    asm.constant(rcx, 3n);
    asm.jump(finish);
    asm.bind(four);
    put(32, 18, 0xf0, 0x07);
    put(33, 12, 0x80, 0x3f);
    put(34, 6, 0x80, 0x3f);
    put(35, 0, 0x80, 0x3f);
    asm.constant(rcx, 4n);
    asm.bind(finish);
    asm.store(r15, 16, rcx);
    asm.constant(rcx, header(object.text, 0));
    asm.store(r15, 0, rcx);
    asm.address(rcx, r15, 32);
    asm.store(r15, 8, rcx);
    asm.constant(rcx, 0n);
    asm.store(r15, 24, rcx);
    asm.op("mov", rax, r15);
    asm.op_constant("add", r15, 40);
    asm.return();
  });

  const reverse = routine(() => {
    const again = asm.label();
    const done = asm.label();
    asm.constant(rax, nil);
    asm.constant(rdx, header(object.cons, 2));
    asm.bind(again);
    asm.op_constant("cmp", rdi, Number(nil));
    asm.jump_if(condition.equal, done);
    asm.store(r15, 0, rdx);
    asm.load(rcx, rdi, 8);
    asm.store(r15, 8, rcx);
    asm.store(r15, 16, rax);
    asm.op("mov", rax, r15);
    asm.op_constant("add", r15, 24);
    asm.load(rdi, rdi, 16);
    asm.jump(again);
    asm.bind(done);
    asm.return();
  });

  const collect_one = routine(() => {
    const ignore = asm.label();
    asm.op_constant("cmp", rsi, Number(finish_input));
    asm.jump_if(condition.equal, ignore);
    asm.store(rdi, instance.state, rsi);
    asm.bind(ignore);
    asm.constant(rdx, 0n);
    asm.return();
  });

  const collect_many = routine(() => {
    const ignore = asm.label();
    asm.op_constant("cmp", rsi, Number(finish_input));
    asm.jump_if(condition.equal, ignore);
    asm.constant(rax, header(object.cons, 2));
    asm.store(r15, 0, rax);
    asm.store(r15, 8, rsi);
    asm.load(rax, rdi, instance.state);
    asm.store(r15, 16, rax);
    asm.store(rdi, instance.state, r15);
    asm.op_constant("add", r15, 24);
    asm.bind(ignore);
    asm.constant(rdx, 0n);
    asm.return();
  });

  const feed = routine(() => {
    const set_slots = asm.enter();
    const text = asm.label();
    const list = asm.label();
    const finish = asm.label();
    const failed = asm.label();
    const decoded = asm.label();
    const three = asm.label();
    const four = asm.label();
    const many = asm.label();
    asm.store(rbp, -8, rdi);
    asm.store(rbp, -16, rsi);
    const send = () => {
      asm.load(rdi, rbp, -8);
      asm.load(rax, rdi, instance.step);
      asm.call_register(rax);
      asm.op("test", rdx, rdx);
      asm.jump_if(condition.not_equal, failed);
      asm.load(rcx, rbp, -8);
      asm.load(rcx, rcx, instance.state);
      asm.op("test", rcx, rcx);
      asm.jump_if(condition.equal, failed);
    };
    asm.op_constant("cmp", rsi, Number(nil));
    asm.jump_if(condition.equal, finish);
    asm.load(rax, rsi, 0);
    asm.op_constant("cmp", rax, object.text);
    asm.jump_if(condition.equal, text);
    asm.bind(list);
    asm.load(rax, rbp, -16);
    asm.op_constant("cmp", rax, Number(nil));
    asm.jump_if(condition.equal, finish);
    asm.load(rsi, rax, 8);
    asm.load(rax, rax, 16);
    asm.store(rbp, -16, rax);
    send();
    asm.jump(list);
    asm.bind(text);
    asm.load(rax, rsi, 8);
    asm.store(rbp, -16, rax);
    asm.load(rcx, rsi, 16);
    asm.op("add", rcx, rax);
    asm.store(rbp, -24, rcx);
    const next = asm.label();
    asm.bind(next);
    asm.load(rcx, rbp, -16);
    asm.load(rax, rbp, -24);
    asm.op("cmp", rcx, rax);
    asm.jump_if(condition.above_equal, finish);
    const trail = (offset: number) => {
      asm.load_byte(rdx, rcx, offset);
      asm.op_constant("and", rdx, 0x3f);
      asm.shift("shl", rsi, 6);
      asm.op("or", rsi, rdx);
    };
    asm.load_byte(rsi, rcx, 0);
    asm.constant(rax, 1n);
    asm.op_constant("cmp", rsi, 0x80);
    asm.jump_if(condition.below, decoded);
    asm.bind(many);
    asm.op_constant("cmp", rsi, 0xe0);
    asm.jump_if(condition.above_equal, three);
    asm.op_constant("and", rsi, 0x1f);
    trail(1);
    asm.constant(rax, 2n);
    asm.jump(decoded);
    asm.bind(three);
    asm.op_constant("cmp", rsi, 0xf0);
    asm.jump_if(condition.above_equal, four);
    asm.op_constant("and", rsi, 0x0f);
    trail(1);
    trail(2);
    asm.constant(rax, 3n);
    asm.jump(decoded);
    asm.bind(four);
    asm.op_constant("and", rsi, 0x07);
    trail(1);
    trail(2);
    trail(3);
    asm.constant(rax, 4n);
    asm.bind(decoded);
    asm.op("add", rcx, rax);
    asm.store(rbp, -16, rcx);
    asm.shift("shl", rsi, 1);
    asm.op_constant("or", rsi, 1);
    send();
    asm.jump(next);
    asm.bind(finish);
    asm.constant(rsi, finish_input);
    send();
    asm.bind(failed);
    asm.leave();
    asm.return();
    set_slots(3);
  });

  const pack_bytes = routine(() => {
    const again = asm.label();
    const done = asm.label();
    asm.op("mov", rax, r15);
    asm.address(rsi, r15, 32);
    asm.store(rax, 8, rsi);
    asm.constant(rcx, header(object.text, 0));
    asm.store(rax, 0, rcx);
    asm.constant(rcx, 0n);
    asm.store(rax, 24, rcx);
    asm.bind(again);
    asm.op_constant("cmp", rdi, Number(nil));
    asm.jump_if(condition.equal, done);
    asm.load(rcx, rdi, 8);
    asm.shift("sar", rcx, 1);
    asm.store_byte(rsi, 0, rcx);
    asm.op_constant("add", rsi, 1);
    asm.load(rdi, rdi, 16);
    asm.jump(again);
    asm.bind(done);
    asm.address(r15, rsi, 7);
    asm.op_constant("and", r15, -8);
    asm.load(rcx, rax, 8);
    asm.op("sub", rsi, rcx);
    asm.store(rax, 16, rsi);
    asm.return();
  });

  const checked_one = routine(() => {
    asm.op_constant("cmp", rax, Number(finish_input));
    asm.jump_if(condition.equal, nothing_sent);
    asm.return();
  });

  return {
    equal, append, length, program_arguments, open_file, remove_file, close_file, read_all, write_to, leave, is_unicode,
    scalars, text_of, scalar, reverse, feed, collect_one, collect_many, trap, overflow, division,
    start, read_input, write, exit, checked_one, pack_bytes,
  };
};
