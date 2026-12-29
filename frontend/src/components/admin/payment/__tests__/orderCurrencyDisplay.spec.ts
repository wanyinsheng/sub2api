import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { i18n } from '@/i18n'
import zh from '@/i18n/locales/zh'
import type { PaymentOrder } from '@/types/payment'
import AdminOrderDetail from '../AdminOrderDetail.vue'
import AdminOrderTable from '../AdminOrderTable.vue'
import AdminRefundDialog from '../AdminRefundDialog.vue'
import OrderTable from '@/components/payment/OrderTable.vue'

const originalLocale = i18n.global.locale.value
beforeEach(() => {
  i18n.global.setLocaleMessage('zh', zh)
  i18n.global.locale.value = 'zh'
})
afterEach(() => { i18n.global.locale.value = originalLocale })

const BaseDialogStub = {
  props: ['show'],
  template: '<div v-if="show"><slot /><slot name="footer" /></div>',
}

const DataTableStub = {
  props: ['data'],
  template: `
    <div>
      <div v-for="row in data" :key="row.id">
        <slot name="cell-pay_amount" :value="row.pay_amount" :row="row" />
      </div>
    </div>
  `,
}

function orderFactory(overrides: Partial<PaymentOrder> = {}): PaymentOrder {
  return {
    id: 1,
    user_id: 10,
    amount: 100,
    pay_amount: 108,
    currency: 'USD',
    fee_rate: 8,
    payment_type: 'stripe',
    out_trade_no: 'sub2_202606250001',
    status: 'COMPLETED',
    order_type: 'subscription',
    created_at: '2026-06-25T10:00:00Z',
    expires_at: '2026-06-25T10:30:00Z',
    refund_amount: 25,
    ...overrides,
  }
}

describe('admin order currency display', () => {
  it('shows the gateway currency on paid/base/fee amounts and the original price basis on subscription refunds', () => {
    const wrapper = mount(AdminOrderDetail, {
      props: {
        show: true,
        order: orderFactory({ currency: 'CNY', amount: 14, refund_amount: 7 }),
      },
      global: {
        plugins: [i18n],
        stubs: {
          BaseDialog: BaseDialogStub,
        },
      },
    })

    const text = wrapper.text()
    expect(text).toContain('¥100.00')
    expect(text).toContain('¥8.00')
    expect(text).toContain('¥108.00')
    expect(text).toContain('订阅金额')
    expect(text).toContain('退款金额（按套餐标价）')
    expect(text).toContain('7.00')
    expect(text).not.toMatch(/积分|充值金额|¥7\.00/)
  })

  it('labels subscription deductions in days and never compares the plan price with a points balance', async () => {
    const wrapper = mount(AdminRefundDialog, {
      props: {
        show: false,
        order: orderFactory({ currency: 'CNY', amount: 9.99, pay_amount: 71.43, fee_rate: 0, refund_amount: 0 }),
        userBalance: 0,
      },
      global: { plugins: [i18n], stubs: { BaseDialog: BaseDialogStub } },
    })
    await wrapper.setProps({ show: true })
    expect(wrapper.text()).toContain('套餐标价')
    expect(wrapper.text()).toContain('¥71.43')
    expect(wrapper.text()).toContain('扣回订阅天数')
    expect(wrapper.text()).not.toMatch(/积分|余额|¥9\.99/)
    expect(wrapper.get<HTMLInputElement>('#refund-amount').element.value).toBe('9.99')
    await wrapper.get('#deduct-balance').setValue(false)
    expect(wrapper.text()).toContain('保留用户的订阅天数')
  })

  it('uses order currency for pay_amount and points for refundable balance amounts', () => {
    const wrapper = mount(AdminRefundDialog, {
      props: {
        show: true,
        order: orderFactory({
          currency: 'USD',
          order_type: 'balance',
          status: 'PARTIALLY_REFUNDED',
          refund_amount: 20,
        }),
        userBalance: 200,
      },
      global: {
        plugins: [i18n],
        stubs: {
          BaseDialog: BaseDialogStub,
        },
      },
    })

    const text = wrapper.text()
    expect(text).toContain('$108.00')
    expect(text).toContain('退款积分')
    expect(text).toContain('100.00 积分')
    expect(text).toContain('20.00 积分')
    expect(text).toContain('80.00 积分')
    expect(text).toContain('200.00 积分')
  })

  it('renders payment currency consistently in the shared order table', () => {
    const wrapper = mount(OrderTable, {
      props: {
        orders: [
          orderFactory({ id: 1, currency: 'USD', amount: 100, pay_amount: 108 }),
          orderFactory({ id: 2, order_type: 'balance', currency: 'CNY', amount: 100, pay_amount: 108 }),
        ],
        loading: false,
        showUser: true,
      },
      global: {
        plugins: [i18n],
        stubs: {
          DataTable: DataTableStub,
          OrderStatusBadge: true,
        },
      },
    })

    const text = wrapper.text()
    expect(text).toContain('$108.00')
    expect(text).toContain('¥108.00')
    expect(text).toContain('100.00 积分')
  })

  it('renders payment currency consistently in the admin order table', () => {
    const wrapper = mount(AdminOrderTable, {
      props: {
        orders: [
          orderFactory({ id: 1, currency: 'USD', amount: 100, pay_amount: 108 }),
          orderFactory({ id: 2, order_type: 'balance', currency: 'CNY', amount: 100, pay_amount: 108 }),
        ],
        loading: false,
        page: 1,
        pageSize: 20,
        total: 2,
      },
      global: {
        plugins: [i18n],
        stubs: {
          DataTable: DataTableStub,
          Icon: true,
          Pagination: true,
          Select: true,
        },
      },
    })

    const text = wrapper.text()
    expect(text).toContain('$108.00')
    expect(text).toContain('¥108.00')
    expect(text).toContain('100.00 积分')
  })
})
